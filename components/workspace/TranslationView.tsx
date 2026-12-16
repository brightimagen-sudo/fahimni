"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, Download, ImageOff, Loader2, RefreshCw } from "lucide-react";
import { MarkdownContent } from "./MarkdownContent";
import { AccessBlockedNotice } from "@/components/ui/AccessBlockedNotice";
import { usePageTask } from "@/lib/usePageExplanations";
import { TRANSLATION_LANGUAGES, translationLanguageLabel } from "@/lib/prompts";
import type { ExtractedPage, PageExplanation, StudySession } from "@/lib/types";
import { buttonStyles } from "@/lib/ui";
import { cn, copyToClipboard, downloadTextFile, safeFileName } from "@/lib/utils";

interface TranslationViewProps {
  session: StudySession;
  overview: string;
  printSignal: number;
  onNotify: (message: string, tone?: "success" | "error") => void;
  onItemsChange?: (items: PageExplanation[]) => void;
  /** Translations bundled with a library book, by language code. They open instantly, no AI needed. */
  prebuilt?: Record<string, PageExplanation[]>;
}

interface RunConfig {
  runId: number;
  targetLang: string;
  keepTerms: boolean;
  /** Ready-made pages for this language (library books). */
  initial?: PageExplanation[];
}

export function TranslationView({ session, overview, printSignal, onNotify, onItemsChange, prebuilt }: TranslationViewProps) {
  const readyLangs = Object.keys(prebuilt ?? {});
  const firstReady = readyLangs[0];
  const [targetLang, setTargetLang] = useState(firstReady ?? "ar");
  const [keepTerms, setKeepTerms] = useState(true);
  const [run, setRun] = useState<RunConfig | null>(() =>
    firstReady && prebuilt
      ? { runId: 1, targetLang: firstReady, keepTerms: false, initial: prebuilt[firstReady] }
      : null,
  );

  const chooseLanguage = (code: string) => {
    setTargetLang(code);
    const ready = prebuilt?.[code];
    if (ready) setRun((current) => ({ runId: (current?.runId ?? 0) + 1, targetLang: code, keepTerms: false, initial: ready }));
  };

  const total = session.selectedTo - session.selectedFrom + 1;

  return (
    <div className="print-area">
      <section className="no-print sheet p-5 sm:p-6">
        <h2 className="font-display text-[1.6rem] font-bold leading-snug text-slate-100">ترجمة المحاضرة</h2>
        <p className="mt-1 max-w-xl text-[14px] leading-7 text-slate-500">
          يُترجم كل صفحة من الصفحات {session.selectedFrom}–{session.selectedTo} ({total} صفحة) كما هي: بالترتيب
          نفسه، وبنفس القوائم والجداول والمعادلات، دون تلخيص.
          {readyLangs.length > 0 ? " اللغات الموسومة «جاهزة» مترجمة مسبقًا وتظهر فورًا، وغيرها تُترجم بالذكاء الاصطناعي عند طلبك." : ""}
        </p>

        <fieldset className="mt-5">
          <legend className="text-[14px] font-medium text-slate-300">اللغة المطلوبة</legend>
          <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="اللغة المطلوبة">
            {TRANSLATION_LANGUAGES.map((language) => (
              <button
                key={language.code}
                type="button"
                role="radio"
                aria-checked={targetLang === language.code}
                onClick={() => chooseLanguage(language.code)}
                className={cn(
                  "focus-ring h-10 rounded-md border px-4 text-[14px] transition-colors",
                  targetLang === language.code
                    ? "border-brand bg-brand text-sheet"
                    : "border-white/25 bg-sheet text-slate-300 hover:border-white/50",
                )}
              >
                {language.label}
                {prebuilt?.[language.code] ? (
                  <span className="ms-1.5 rounded bg-marker px-1.5 py-0.5 text-[11px] font-medium leading-none text-[#111B34]">جاهزة</span>
                ) : null}
              </button>
            ))}
          </div>
        </fieldset>

        {targetLang === "ar" && !prebuilt?.[targetLang] ? (
          <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-[14px] leading-7 text-slate-400">
            <input
              type="checkbox"
              checked={keepTerms}
              onChange={(event) => setKeepTerms(event.target.checked)}
              className="mt-2 h-4 w-4 accent-[#3347D6]"
            />
            أبقِ المصطلح الإنجليزي بين قوسين بعد مقابله العربي
          </label>
        ) : null}

        <div className="mt-5">
          <button
            type="button"
            onClick={() =>
              setRun({ runId: (run?.runId ?? 0) + 1, targetLang, keepTerms: targetLang === "ar" ? keepTerms : false })
            }
            className={buttonStyles(prebuilt?.[targetLang] ? "secondary" : "primary", "md")}
          >
            {prebuilt?.[targetLang] ? "أعد الترجمة بالذكاء الاصطناعي" : run ? "ترجم من جديد" : "ترجم الصفحات"}
          </button>
        </div>
      </section>

      {run ? (
        <TranslationRunner
          key={run.runId}
          session={session}
          overview={overview}
          config={run}
          printSignal={printSignal}
          onNotify={onNotify}
          onItemsChange={onItemsChange}
        />
      ) : (
        <div className="no-print mt-4 border-s-2 border-pen ps-4 text-[14px] leading-7 text-slate-500">
          اختر اللغة ثم اضغط «ترجم الصفحات». ستظهر كل صفحة بجانب أصلها فور اكتمالها.
        </div>
      )}
    </div>
  );
}

interface RunnerProps {
  session: StudySession;
  overview: string;
  config: RunConfig;
  printSignal: number;
  onNotify: (message: string, tone?: "success" | "error") => void;
  onItemsChange?: (items: PageExplanation[]) => void;
}

function TranslationRunner({ session, overview, config, onNotify, onItemsChange }: RunnerProps) {
  const state = usePageTask(session, {
    task: "translate",
    extra: { targetLang: config.targetLang, keepTerms: config.keepTerms },
    overview,
    initial: config.initial,
  });
  const { items, doneCount, failedCount, total, running, fatalError, fatalCode } = state;

  useEffect(() => {
    onItemsChange?.(items);
  }, [items, onItemsChange]);
  const percent = total ? Math.round((doneCount / total) * 100) : 100;
  const label = translationLanguageLabel(config.targetLang);
  const rtl = config.targetLang === "ar";

  const sourceByPage = useMemo(() => {
    const map = new Map<number, ExtractedPage>();
    for (const page of session.pages) map.set(page.pageNumber, page);
    return map;
  }, [session.pages]);

  const markdown = useMemo(
    () =>
      items
        .filter((item) => item.status === "done")
        .map((item) => `## صفحة ${item.pageNumber}\n\n${item.content}`)
        .join("\n\n---\n\n"),
    [items],
  );

  const copy = async () => {
    const ok = await copyToClipboard(markdown);
    onNotify(ok ? "تم نسخ الترجمة" : "تعذّر النسخ من المتصفح.", ok ? "success" : "error");
  };

  const download = () => {
    const name = `${safeFileName(session.fileName.replace(/\.pdf$/i, "") || "fahimni")}-${config.targetLang}.md`;
    downloadTextFile(name, markdown);
    onNotify("تم تنزيل الترجمة");
  };

  return (
    <div className="mt-4">
      <div className="no-print sheet p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-[14px]">
          <span className="inline-flex items-center gap-2 text-slate-300">
            {doneCount === total ? (
              <CheckCircle2 className="h-4 w-4 text-tick" />
            ) : running ? (
              <Loader2 className="h-4 w-4 animate-spin text-brand-soft" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-gold-light" />
            )}
            {doneCount === total
              ? `اكتملت الترجمة إلى ${label}: ${total} صفحة`
              : running
                ? `نترجم إلى ${label}… ${doneCount} من ${total}`
                : `تُرجمت ${doneCount} من ${total} صفحة`}
          </span>
          <span className="flex items-center gap-2">
            <button type="button" onClick={copy} disabled={!markdown} className={buttonStyles("secondary", "sm")}>
              <Copy className="h-3.5 w-3.5" />
              نسخ
            </button>
            <button type="button" onClick={download} disabled={!markdown} className={buttonStyles("secondary", "sm")}>
              <Download className="h-3.5 w-3.5" />
              تنزيل
            </button>
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
          <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${percent}%` }} />
        </div>
        {failedCount > 0 && !running ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[13px] text-pen-dark">
            <span>تعذّرت ترجمة {failedCount} صفحة. يمكنك إعادة محاولتها.</span>
            <button type="button" onClick={state.retryFailed} className={buttonStyles("secondary", "sm")}>
              <RefreshCw className="h-3.5 w-3.5" />
              أعد الصفحات الفاشلة
            </button>
          </div>
        ) : null}
        {fatalError ? (
          <AccessBlockedNotice
            className="mt-3"
            title="توقفت الترجمة"
            message={fatalError}
            code={fatalCode}
          />
        ) : null}
      </div>

      <div className="mt-3 space-y-3">
        {items.map((item) => (
          <TranslationCard
            key={item.pageNumber}
            item={item}
            source={sourceByPage.get(item.pageNumber)}
            rtl={rtl}
            onRetry={state.retryPage}
          />
        ))}
      </div>
    </div>
  );
}

function TranslationCard({
  item,
  source,
  rtl,
  onRetry,
}: {
  item: PageExplanation;
  source?: ExtractedPage;
  rtl: boolean;
  onRetry: (pageNumber: number) => void;
}) {
  return (
    <section id={`tr-page-${item.pageNumber}`} className="sheet section-card ruled scroll-mt-28 overflow-hidden">
      <div className="grid grid-cols-[3.9rem_minmax(0,1fr)]">
        <div className="pt-4 text-center">
          <span className="font-display text-[1.5rem] font-bold leading-none text-pen">{item.pageNumber}</span>
        </div>

        <div className="translation-grid grid gap-0 md:grid-cols-2">
          <div className="no-print border-b border-dashed border-white/[0.18] p-4 md:border-b-0 md:border-e">
            <p className="mb-2 text-[12px] text-slate-500">الأصل</p>
            <pre
              dir="auto"
              className="max-h-[28rem] overflow-auto whitespace-pre-wrap break-words font-sans text-[13.5px] leading-7 text-slate-400"
            >
              {source?.text || ""}
            </pre>
          </div>

          <div className="p-4" dir={rtl ? "rtl" : "ltr"}>
            {item.status === "done" ? (
              <MarkdownContent content={item.content} dir={rtl ? "rtl" : "ltr"} />
            ) : item.status === "empty" ? (
              <p className="flex items-start gap-2 text-[14px] leading-7 text-slate-500">
                <ImageOff className="mt-1.5 h-4 w-4 shrink-0" />
                {item.content}
              </p>
            ) : item.status === "failed" ? (
              <div className="text-[14px] leading-7 text-pen-dark">
                <p>{item.error || "تعذّرت ترجمة هذه الصفحة."}</p>
                <button
                  type="button"
                  onClick={() => onRetry(item.pageNumber)}
                  className={buttonStyles("secondary", "sm", "no-print mt-2")}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  إعادة المحاولة
                </button>
              </div>
            ) : (
              <div className="space-y-2" aria-hidden="true">
                <div className="h-2.5 w-11/12 animate-pulse rounded bg-white/[0.07]" />
                <div className="h-2.5 w-3/4 animate-pulse rounded bg-white/[0.06]" />
                <div className="h-2.5 w-5/6 animate-pulse rounded bg-white/[0.05]" />
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
