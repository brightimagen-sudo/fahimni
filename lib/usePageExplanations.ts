"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { requestExplain, ExplainRequestError } from "./explainClient";
import { createInitialPageExplanations, parsePageOutput, cleanTranslation } from "./pages";
import { buildDocumentText, clipDocumentText, PAGE_CHUNK_CHARS, splitPageText } from "./text";
import type { ExtractedPage, PageExplanation, StudySession } from "./types";

const CONCURRENCY = 3;
const MAX_ATTEMPTS = 4;
const RETRY_DELAYS_MS = [2500, 6000, 12000];
const CONTEXT_CHARS = 450;
const OVERVIEW_INPUT_CHARS = 14_000;

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = window.setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

function tail(text: string, chars: number): string {
  const clean = text.trim();
  return clean.length <= chars ? clean : `…${clean.slice(-chars)}`;
}

function head(text: string, chars: number): string {
  const clean = text.trim();
  return clean.length <= chars ? clean : `${clean.slice(0, chars)}…`;
}

export type RefineKind = "simpler" | "deeper" | "example" | "wrong";

export interface PageExplanationsState {
  items: PageExplanation[];
  overview: string;
  /** Set when every remaining page would fail the same way (bad key, wrong model, expired access...). */
  fatalError: string | null;
  /** Error code behind fatalError (e.g. ACCESS_EXPIRED) so the UI can offer the right action. */
  fatalCode: string | null;
  doneCount: number;
  failedCount: number;
  total: number;
  running: boolean;
  retryPage: (pageNumber: number) => void;
  /** Re-explain one page: simpler, deeper, with an example, or after reporting a mistake. */
  refinePage: (pageNumber: number, kind: RefineKind) => void;
  retryFailed: () => void;
}

/**
 * Explains the selected pages one by one (a few in parallel). Every page gets exactly one card;
 * pages that fail after retries stay visible as failed cards with a retry button.
 */
export interface PageTaskOptions {
  /** "page" = study explanation, "translate" = faithful translation of each page. */
  task: "page" | "translate";
  /** Extra request fields (e.g. targetLang, keepTerms for translation). */
  extra?: Record<string, unknown>;
  /** Lecture overview computed elsewhere; when omitted the explanation task builds its own. */
  overview?: string;
  /** Ready-made cards (e.g. a book's bundled translation): only pages not "done" are requested. */
  initial?: PageExplanation[];
  /** false = لا توليد تلقائي (مثل باقة الخدمتين التي لا تشمل الشرح). */
  auto?: boolean;
}

export function usePageExplanations(
  session: StudySession,
  overview?: string,
  options?: { auto?: boolean },
): PageExplanationsState {
  return usePageTask(session, { task: "page", overview, auto: options?.auto });
}

export function usePageTask(
  session: StudySession,
  options: PageTaskOptions,
): PageExplanationsState {
  const { task, extra } = options;
  const auto = options.auto !== false;
  const [items, setItems] = useState<PageExplanation[]>(() =>
    options.initial ??
    (task === "page"
      ? session.pageExplanations
      : createInitialPageExplanations(session.pages, session.selectedFrom, session.selectedTo)),
  );
  const [overview, setOverview] = useState("");
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [fatalCode, setFatalCode] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const runId = 0;

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const overviewRef = useRef("");
  const refineRef = useRef(new Map<number, { kind: RefineKind; previous: string; title: string }>());
  if (options.overview !== undefined && (task !== "page" || options.overview)) overviewRef.current = options.overview;
  const extraRef = useRef(extra);
  extraRef.current = extra;

  const pagesByNumber = useMemo(() => {
    const map = new Map<number, ExtractedPage>();
    for (const page of session.pages) map.set(page.pageNumber, page);
    return map;
  }, [session.pages]);

  const patch = useCallback((pageNumber: number, update: Partial<PageExplanation>) => {
    setItems((current) =>
      current.map((item) => (item.pageNumber === pageNumber ? { ...item, ...update } : item)),
    );
  }, []);

  const explainOne = useCallback(
    async (pageNumber: number, signal: AbortSignal): Promise<void> => {
      const page = pagesByNumber.get(pageNumber);
      if (!page) return;

      const prev = pagesByNumber.get(pageNumber - 1);
      const next = pagesByNumber.get(pageNumber + 1);
      const inRange = (candidate?: ExtractedPage) =>
        candidate &&
        candidate.pageNumber >= session.selectedFrom &&
        candidate.pageNumber <= session.selectedTo
          ? candidate
          : undefined;
      const prevPage = inRange(prev);
      const nextPage = inRange(next);

      const refine = refineRef.current.get(pageNumber);
      patch(pageNumber, { status: "loading", error: undefined });

      // الصفحة الأطول من حد الخادم تُقسَّم لأجزاء متسلسلة بدل أن يُقتطع آخرها بصمت.
      const parts = splitPageText(page.text, PAGE_CHUNK_CHARS);
      const multiPart = parts.length > 1;
      const partResults: Array<{ title: string; content: string }> = [];
      let lastError: unknown = null;

      for (let partIndex = 0; partIndex < parts.length; partIndex += 1) {
        let partDone = false;
        for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
          if (signal.aborted) return;
          try {
            const raw = await requestExplain(
              task,
              {
                ...(extraRef.current ?? {}),
                mode: session.mode,
                fileName: session.fileName,
                pageNumber,
                from: session.selectedFrom,
                to: session.selectedTo,
                pageCount: session.pageCount,
                language: session.language,
                text: parts[partIndex],
                ...(multiPart ? { partIndex: partIndex + 1, partCount: parts.length } : {}),
                prevText: prevPage ? tail(prevPage.text, CONTEXT_CHARS) : "",
                nextText: nextPage ? head(nextPage.text, CONTEXT_CHARS) : "",
                overview: overviewRef.current,
                ...(refine ? { refine: refine.kind, previous: refine.previous.slice(0, 3500) } : {}),
              },
              signal,
            );
            if (signal.aborted) return;
            const parsed =
              task === "translate"
                ? { title: "", content: cleanTranslation(raw) }
                : parsePageOutput(raw, pageNumber);
            if (parsed.content.length < 3) throw new ExplainRequestError("رد فارغ", { code: "INCOMPLETE_RESPONSE", status: 502 });
            partResults.push(parsed);
            partDone = true;
            break;
          } catch (error) {
            if (signal.aborted || (error instanceof DOMException && error.name === "AbortError")) return;
            lastError = error;
            if (error instanceof ExplainRequestError && error.fatal) throw error;
            const retryable = error instanceof ExplainRequestError ? error.retryable : true;
            if (!retryable || attempt === MAX_ATTEMPTS - 1) break;
            const base = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
            await sleep(base + Math.random() * 800, signal);
          }
        }
        if (!partDone) break;
      }

      if (partResults.length === parts.length) {
        refineRef.current.delete(pageNumber);
        const title = partResults[0]?.title || `صفحة ${pageNumber}`;
        const content = partResults
          .map((result, index) => {
            if (index === 0) return result.content;
            return task === "translate"
              ? result.content
              : `### تكملة الصفحة — الجزء ${index + 1} من ${parts.length}\n\n${result.content}`;
          })
          .join("\n\n---\n\n");
        patch(pageNumber, { status: "done", title, content, error: undefined });
        return;
      }

      if (refine) {
        // Keep the explanation the student already had instead of losing it.
        refineRef.current.delete(pageNumber);
        patch(pageNumber, {
          status: "done",
          title: refine.title,
          content: refine.previous,
          error: "تعذّر تحسين الشرح الآن، فأبقينا الشرح السابق. حاول مرة أخرى بعد قليل.",
        });
        return;
      }

      patch(pageNumber, {
        status: "failed",
        error:
          lastError instanceof Error
            ? lastError.message
            : "تعذّر شرح هذه الصفحة. أعد المحاولة.",
      });
    },
    [pagesByNumber, patch, session, task],
  );

  const runQueue = useCallback(
    async (pageNumbers: number[], signal: AbortSignal) => {
      const queue = [...pageNumbers];
      const state: { fatal: ExplainRequestError | null } = { fatal: null };

      const worker = async () => {
        while (!signal.aborted && !state.fatal) {
          const pageNumber = queue.shift();
          if (pageNumber === undefined) return;
          try {
            await explainOne(pageNumber, signal);
          } catch (error) {
            if (error instanceof ExplainRequestError) {
              state.fatal = error;
              patch(pageNumber, { status: "failed", error: error.message });
            }
            return;
          }
        }
      };

      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));

      if (state.fatal && !signal.aborted) {
        const message = state.fatal.message;
        setFatalError(message);
        setFatalCode(state.fatal.code);
        // Pages that never started are marked failed so they can be retried after fixing the cause.
        setItems((current) =>
          current.map((item) =>
            item.status === "pending" || item.status === "loading"
              ? { ...item, status: "failed", error: message }
              : item,
          ),
        );
      }
    },
    [explainOne, patch],
  );

  // Initial run (and re-run when `runId` changes via retry helpers is handled separately below).
  useEffect(() => {
    if (!auto) return;
    const controller = new AbortController();
    const { signal } = controller;
    setFatalError(null);
    setFatalCode(null);

    const job = async () => {
      setRunning(true);
      const pending = itemsRef.current.filter((item) => item.status === "pending" || item.status === "loading")
        .map((i) => i.pageNumber);

      // 1) نبذة قصيرة عن المحاضرة لتوحيد المصطلحات (غير حرجة: إن فشلت نكمل بدونها)
      if (task === "page" && pending.length > 1) {
        const selected = session.pages.filter(
          (page) =>
            page.pageNumber >= session.selectedFrom && page.pageNumber <= session.selectedTo,
        );
        const documentText = clipDocumentText(buildDocumentText(selected), OVERVIEW_INPUT_CHARS).text;
        try {
          const text = await requestExplain(
            "overview",
            { fileName: session.fileName, documentText, mode: session.mode },
            signal,
          );
          if (signal.aborted) return;
          overviewRef.current = text.trim().slice(0, 1600);
          setOverview(overviewRef.current);
        } catch (error) {
          if (signal.aborted) return;
          if (error instanceof ExplainRequestError && error.fatal) {
            setFatalError(error.message);
            setFatalCode(error.code);
            setItems((current) =>
              current.map((item) =>
                item.status === "pending" ? { ...item, status: "failed", error: error.message } : item,
              ),
            );
            setRunning(false);
            return;
          }
        }
      }

      // 2) كل صفحة على حدة، بالتوازي المحدود
      await runQueue(pending, signal);
      if (!signal.aborted) setRunning(false);
    };

    void job();
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId, auto]);

  const retryController = useRef<AbortController | null>(null);

  useEffect(() => () => retryController.current?.abort(), []);

  const retryPages = useCallback(
    (pageNumbers: number[]) => {
      if (pageNumbers.length === 0) return;
      // Reuse one controller so several retries/refinements started together all run.
      const controller =
        retryController.current && !retryController.current.signal.aborted
          ? retryController.current
          : new AbortController();
      retryController.current = controller;
      setFatalError(null);
      setFatalCode(null);
      setRunning(true);
      setItems((current) =>
        current.map((item) =>
          pageNumbers.includes(item.pageNumber)
            ? { ...item, status: "pending", error: undefined }
            : item,
        ),
      );
      void runQueue(pageNumbers, controller.signal).finally(() => {
        if (!controller.signal.aborted) setRunning(false);
      });
    },
    [runQueue],
  );

  const refinePage = useCallback(
    (pageNumber: number, kind: RefineKind) => {
      const current = itemsRef.current.find((item) => item.pageNumber === pageNumber);
      if (!current || current.status !== "done") return;
      refineRef.current.set(pageNumber, { kind, previous: current.content, title: current.title });
      retryPages([pageNumber]);
    },
    [retryPages],
  );

  const retryPage = useCallback((pageNumber: number) => retryPages([pageNumber]), [retryPages]);
  const retryFailed = useCallback(
    () =>
      retryPages(
        itemsRef.current.filter((item) => item.status === "failed").map((item) => item.pageNumber),
      ),
    [retryPages],
  );

  const doneCount = items.filter((item) => item.status === "done" || item.status === "empty").length;
  const failedCount = items.filter((item) => item.status === "failed").length;

  return {
    items,
    overview,
    fatalError,
    fatalCode,
    doneCount,
    failedCount,
    total: items.length,
    running,
    retryPage,
    refinePage,
    retryFailed,
  };
}

