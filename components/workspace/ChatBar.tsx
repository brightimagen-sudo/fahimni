"use client";

import { isAccessBlockCode } from "@/lib/explainClient";
import { SITE_CONFIG } from "@/lib/siteConfig";
import { userAiHeaders } from "@/lib/userKey";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUp,
  ArrowUpLeft,
  ChevronDown,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { MarkdownContent } from "./MarkdownContent";
import { CHAT_SUGGESTIONS } from "@/lib/modes";
import { buildDocumentText } from "@/lib/text";
import { selectRelevantPages } from "@/lib/pages";
import type {
  ApiErrorResponse,
  ChatMessage,
  ChatSuccessResponse,
  StudySession,
} from "@/lib/types";
import { buttonStyles } from "@/lib/ui";
import { cn } from "@/lib/utils";

/** ما يُرسل إلى /api/chat كسياق للإجابة. */
export interface ChatContextPayload {
  documentText: string;
  explanation: string;
  fileName: string;
  extraContext?: string;
  /** مصادر تُعرض تحت الإجابة (اسم الكتاب ورقم الصفحة). */
  sources?: Array<{ title: string; page: number }>;
}

export type ChatTurn = { role: "user" | "assistant"; content: string };

interface ChatBarProps {
  /** محاضرة مرفوعة: يُستخرج منها السياق تلقائيًا. */
  session?: StudySession;
  /** يبني السياق بنفسه (للكتب والمكتبة) بدل الاعتماد على session. */
  resolveContext?: (question: string, history: ChatTurn[]) => Promise<ChatContextPayload> | ChatContextPayload;
  /** floating = شريط ثابت أسفل الشاشة · inline = بطاقة داخل الصفحة تظهر تحت الكتاب. */
  variant?: "floating" | "inline";
  suggestions?: string[];
  title?: string;
  subtitle?: string;
  welcome?: string;
  placeholder?: string;
  footerLabel?: string;
  loadingLabel?: string;
  defaultExpanded?: boolean;
  /** يحفظ المحادثة في localStorage بهذا المفتاح لتبقى عند إعادة التحميل والعودة لاحقًا. */
  storageKey?: string;
  mode?: StudySession["mode"];
  headerExtra?: ReactNode;
  /** طلب خارجي (من زر «اسأل عن هذه الصفحة») بإرسال سؤال تلقائيًا. */
  askRequest?: { id: number; question: string } | null;
}

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

interface StoredChat {
  messages: ChatMessage[];
  sources: Record<string, Array<{ title: string; page: number }>>;
}

function loadStored(key?: string): StoredChat {
  if (!key || typeof window === "undefined") return { messages: [], sources: {} };
  try {
    const raw = window.localStorage.getItem(`fahimni:chat:${key}`);
    if (!raw) return { messages: [], sources: {} };
    const parsed = JSON.parse(raw) as Partial<StoredChat>;
    const messages = Array.isArray(parsed.messages)
      ? parsed.messages.filter(
          (message): message is ChatMessage =>
            Boolean(message) &&
            (message.role === "user" || message.role === "assistant") &&
            typeof message.content === "string" &&
            typeof message.id === "string",
        )
      : [];
    return {
      messages: messages.slice(-30),
      sources: parsed.sources && typeof parsed.sources === "object" ? parsed.sources : {},
    };
  } catch {
    return { messages: [], sources: {} };
  }
}

export function ChatBar({
  session,
  resolveContext,
  variant = "floating",
  suggestions,
  title = "مساعد فَهِّمني",
  subtitle,
  welcome,
  placeholder = "اسأل عن أي فكرة في المحاضرة…",
  footerLabel,
  loadingLabel = "أقرأ محاضرتك…",
  defaultExpanded = false,
  storageKey,
  mode = "simple",
  headerExtra,
  askRequest,
}: ChatBarProps) {
  const inline = variant === "inline";
  const initial = useMemo(() => loadStored(storageKey), [storageKey]);
  const [messages, setMessages] = useState<ChatMessage[]>(initial.messages);
  const [sourcesById, setSourcesById] = useState(initial.sources);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(defaultExpanded || inline);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastQuestionRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const selectedPages = useMemo(
    () =>
      (session?.pages ?? []).filter(
        (page) =>
          page.pageNumber >= (session?.selectedFrom ?? 1) &&
          page.pageNumber <= (session?.selectedTo ?? Number.MAX_SAFE_INTEGER),
      ),
    [session?.pages, session?.selectedFrom, session?.selectedTo],
  );

  const chips = suggestions ?? CHAT_SUGGESTIONS;
  const label = footerLabel ?? session?.fileName ?? "";

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  useEffect(() => {
    if (!storageKey) return;
    try {
      window.localStorage.setItem(
        `fahimni:chat:${storageKey}`,
        JSON.stringify({ messages: messages.slice(-30), sources: sourcesById }),
      );
    } catch {
      // التخزين غير متاح أو ممتلئ: تبقى المحادثة في الذاكرة فقط
    }
  }, [messages, sourcesById, storageKey]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node || !expanded || messages.length === 0) return;
    node.scrollTo({ top: node.scrollHeight, behavior: "smooth" });
  }, [messages, loading, error, expanded]);

  const sendQuestion = useCallback(
    async (rawQuestion: string) => {
      const question = rawQuestion.trim().slice(0, 2000);
      if (!question || loading) return;

      const history: ChatTurn[] = messages
        .filter((message) => message.content.trim())
        .slice(-8)
        .map((message) => ({ role: message.role, content: message.content }));

      const userMessage: ChatMessage = {
        id: createId(),
        role: "user",
        content: question,
      };

      lastQuestionRef.current = question;
      setError(null);
      setErrorCode(null);
      setLoading(true);
      setExpanded(true);
      setInput("");
      setMessages((current) => [...current, userMessage]);

      if (textareaRef.current) {
        textareaRef.current.style.height = "auto";
      }

      let timedOut = false;
      const controller = new AbortController();
      abortRef.current = controller;
      const timeout = window.setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 90_000);

      try {
        let context: ChatContextPayload;
        if (resolveContext) {
          context = await resolveContext(question, history);
        } else if (session) {
          // الصفحات الأقرب لسؤالك (مع أي صفحة تسميها) تُرسل أولًا.
          const lastUserTurns = history.filter((turn) => turn.role === "user").slice(-1);
          context = {
            documentText: buildDocumentText(
              selectRelevantPages(
                selectedPages,
                [question, ...lastUserTurns.map((turn) => turn.content)].join(" "),
                21_000,
              ),
            ),
            explanation: session.explanation,
            fileName: session.fileName,
          };
        } else {
          throw new Error("لا توجد مادة لهذه المحادثة بعد.");
        }

        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...userAiHeaders() },
          cache: "no-store",
          signal: controller.signal,
          body: JSON.stringify({
            question,
            history,
            explanation: context.explanation,
            documentText: context.documentText,
            fileName: context.fileName,
            extraContext: context.extraContext,
            mode: session?.mode ?? mode,
          }),
        });

        const data = (await response.json().catch(() => null)) as
          | (Partial<ChatSuccessResponse> & Partial<ApiErrorResponse>)
          | null;

        if (!response.ok || !data?.answer) {
          const failure = new Error(
            data?.error ||
              "تعذّر الحصول على إجابة الآن. تحقق من إعدادات مزوّد الذكاء الاصطناعي.",
          ) as Error & { code?: string };
          failure.code = data?.code;
          throw failure;
        }

        const answerId = createId();
        setMessages((current) => [
          ...current,
          {
            id: answerId,
            role: "assistant",
            content: data.answer as string,
          },
        ]);
        if (context.sources?.length) {
          setSourcesById((current) => ({ ...current, [answerId]: context.sources ?? [] }));
        }
      } catch (sendError) {
        setMessages((current) =>
          current.filter((message) => message.id !== userMessage.id),
        );

        if (timedOut) {
          setError(
            "استغرق الرد وقتًا أطول من المتوقع. أعد المحاولة، أو اطرح سؤالًا أقصر.",
          );
        } else if (
          sendError instanceof DOMException &&
          sendError.name === "AbortError"
        ) {
          setError("تم إلغاء الطلب. أعد المحاولة عندما تكون جاهزًا.");
        } else {
          setErrorCode(
            sendError instanceof Error
              ? ((sendError as Error & { code?: string }).code ?? null)
              : null,
          );
          setError(
            sendError instanceof Error && sendError.message
              ? sendError.message
              : "تعذّر الحصول على إجابة. أعد المحاولة.",
          );
        }
      } finally {
        window.clearTimeout(timeout);
        abortRef.current = null;
        setLoading(false);
      }
    },
    [loading, messages, mode, resolveContext, selectedPages, session],
  );

  /* ------------------- سؤال تلقائي من «اسأل عن هذه الصفحة» ------------------- */
  const handledAskRef = useRef<number | null>(null);
  const pendingAskRef = useRef<{ id: number; question: string } | null>(null);

  useEffect(() => {
    if (!askRequest || handledAskRef.current === askRequest.id) return;
    setExpanded(true);
    if (loading) {
      pendingAskRef.current = askRequest;
      return;
    }
    handledAskRef.current = askRequest.id;
    void sendQuestion(askRequest.question);
  }, [askRequest, loading, sendQuestion]);

  useEffect(() => {
    if (loading) return;
    const pending = pendingAskRef.current;
    if (!pending || handledAskRef.current === pending.id) return;
    pendingAskRef.current = null;
    handledAskRef.current = pending.id;
    void sendQuestion(pending.question);
  }, [loading, sendQuestion]);

  const handleSubmit = () => {
    if (!input.trim() || loading) return;
    void sendQuestion(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      handleSubmit();
    }
  };

  const handleInputChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setInput(event.target.value);
    const target = event.currentTarget;
    target.style.height = "auto";
    target.style.height = `${Math.min(target.scrollHeight, 120)}px`;
  };

  const clearChat = () => {
    if (loading) return;
    setMessages([]);
    setSourcesById({});
    setError(null);
    setErrorCode(null);
    lastQuestionRef.current = null;
  };

  const assistantCount = messages.filter((m) => m.role === "assistant").length;

  const header = (
    <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] px-3.5 py-2.5">
      <div className="flex min-w-0 items-center gap-2">
        <span className="relative grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-brand/20 bg-brand/[0.07]">
          <Sparkles className="h-3.5 w-3.5 text-brand-soft" />
          <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-gold" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-slate-200">{title}</p>
          <p className="truncate text-[9px] text-slate-600">
            {messages.length > 0
              ? `${assistantCount} رد مرتبط بمادتك`
              : subtitle ?? "اسأل عن أي فكرة في هذه المحاضرة"}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-0.5">
        {headerExtra}
        {messages.length > 0 ? (
          <button
            type="button"
            onClick={clearChat}
            disabled={loading}
            className="focus-ring grid h-7 w-7 place-items-center rounded-md text-slate-600 transition hover:bg-rose-400/10 hover:text-rose-300 disabled:opacity-40"
            aria-label="مسح المحادثة"
            title="مسح المحادثة"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        ) : null}
        {!inline ? (
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="focus-ring grid h-7 w-7 place-items-center rounded-md text-slate-600 transition hover:bg-white/[0.05] hover:text-slate-300"
            aria-label="تصغير المحادثة"
            title="تصغير المحادثة"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
    </div>
  );

  const body = (
    <div
      ref={scrollRef}
      className={cn(
        "nice-scroll overflow-y-auto px-3.5 py-4",
        inline ? "max-h-[30rem] min-h-[11rem]" : "max-h-[46vh] sm:max-h-[48vh]",
      )}
      role="log"
      aria-live="polite"
      aria-label="محادثة حول المادة"
    >
      {messages.length === 0 && !error ? (
        <div className="mb-4 rounded-xl border border-brand/12 bg-brand/[0.035] p-3">
          <p className="text-[11px] font-medium text-slate-200">أنا معك داخل هذه المادة 👋</p>
          <p className="mt-1 text-[10px] leading-5 text-slate-500">
            {welcome ??
              "اطلب توضيحًا، مثالًا أسهل، جدول مقارنة، أو اسأل عمّا قد يأتي في الامتحان. سأجيب من محتوى ملفك أولًا."}
          </p>
        </div>
      ) : null}

      <div className="space-y-3.5">
        {messages.map((message) =>
          message.role === "user" ? (
            <div key={message.id} className="flex justify-end">
              <div
                className="max-w-[88%] whitespace-pre-wrap rounded-2xl rounded-se-md border border-brand/20 bg-brand/[0.1] px-3.5 py-2.5 text-[11.5px] leading-6 text-slate-100"
                dir="auto"
              >
                {message.content}
              </div>
            </div>
          ) : (
            <div key={message.id} className="flex gap-2.5">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-brand/20 bg-brand/[0.06]">
                <Sparkles className="h-3 w-3 text-brand-soft" />
              </span>
              <div className="min-w-0 max-w-[92%]">
                <div className="rounded-xl rounded-ss-md border border-white/[0.065] bg-white/[0.022] px-3.5 py-2.5">
                  <MarkdownContent
                    content={message.content}
                    compact
                    className="text-[11.5px] leading-6 text-slate-300"
                  />
                </div>
                {sourcesById[message.id]?.length ? (
                  <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="المصادر">
                    {sourcesById[message.id].map((source) => (
                      <li
                        key={`${source.title}-${source.page}`}
                        className="rounded-md border border-white/[0.12] bg-sheet px-2 py-0.5 text-[10.5px] text-slate-500"
                      >
                        {source.title} · ص {source.page}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          ),
        )}

        {loading ? (
          <div className="flex gap-2.5">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-brand/20 bg-brand/[0.06]">
              <Sparkles className="h-3 w-3 text-brand-soft" />
            </span>
            <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.065] bg-white/[0.022] px-3.5 py-3">
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="ms-1 text-[9px] text-slate-600">{loadingLabel}</span>
            </div>
          </div>
        ) : null}
      </div>

      <AnimatePresence initial={false}>
        {error ? (
          <motion.div
            initial={{ opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: "auto", marginTop: 12 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-xl border border-rose-400/20 bg-rose-400/[0.055] p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[10px] font-medium text-rose-200">تعذّر الحصول على إجابة</p>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  className="focus-ring rounded p-0.5 text-rose-300/60 transition hover:text-rose-200"
                  aria-label="إغلاق رسالة الخطأ"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
              <p className="mt-1 text-[10px] leading-5 text-rose-100/65">{error}</p>
              {isAccessBlockCode(errorCode) ? (
                <a
                  href={`https://wa.me/${SITE_CONFIG.whatsappNumber}?text=${encodeURIComponent(
                    "مرحبًا، أريد تجديد اشتراكي في موقع فَهِّمني",
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonStyles("gold", "sm", "mt-2")}
                >
                  تجديد عبر واتساب
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  if (lastQuestionRef.current) {
                    void sendQuestion(lastQuestionRef.current);
                  }
                }}
                disabled={loading}
                className="mt-2 inline-flex items-center gap-1 rounded-md border border-rose-400/25 bg-rose-400/[0.08] px-2 py-1 text-[9px] text-rose-200 transition hover:bg-rose-400/[0.14] disabled:opacity-40"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                إعادة المحاولة
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {messages.length === 0 && !loading ? (
        <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {chips.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => void sendQuestion(suggestion)}
              className="focus-ring group flex items-start gap-2 rounded-xl border border-white/[0.065] bg-white/[0.018] p-2.5 text-start text-[10px] leading-5 text-slate-400 transition hover:border-brand/20 hover:bg-brand/[0.04] hover:text-slate-200"
            >
              <ArrowUpLeft className="mt-0.5 h-3 w-3 shrink-0 text-slate-600 transition group-hover:text-brand-soft" />
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );

  const composer = (
    <div className={cn(inline ? "border-t border-white/[0.08] p-2" : "glass-bar rounded-2xl p-1.5 shadow-[0_22px_70px_-24px_rgba(17,27,52,0.5)]")}>
      <div className="flex items-end gap-1.5">
        {!inline ? (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className={cn(
              "focus-ring relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border transition-colors",
              expanded
                ? "border-brand/25 bg-brand/[0.08] text-brand-soft"
                : "border-white/[0.07] bg-white/[0.025] text-slate-500 hover:border-brand/20 hover:text-brand-soft",
            )}
            aria-label="فتح المحادثة والأسئلة المقترحة"
            title="مساعد المحاضرة"
            aria-expanded={expanded}
          >
            <Sparkles className="h-4 w-4" />
            {messages.length > 0 ? (
              <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full border border-paper bg-brand px-1 font-mono text-[8px] font-semibold text-sheet">
                {messages.length}
              </span>
            ) : null}
          </button>
        ) : null}

        <textarea
          ref={textareaRef}
          value={input}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setExpanded(true)}
          placeholder={placeholder}
          rows={1}
          maxLength={2000}
          className="focus-ring max-h-[120px] min-h-[40px] flex-1 resize-none bg-transparent px-1.5 py-2.5 text-[12.5px] leading-6 text-slate-200 placeholder:text-slate-600 focus-visible:outline-none"
          aria-label="اكتب سؤالك"
        />

        <button
          type="button"
          onClick={handleSubmit}
          disabled={!input.trim() || loading}
          className="focus-ring grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-sheet shadow-[0_8px_24px_-10px_rgba(47,67,216,0.8)] transition hover:bg-brand-light disabled:bg-white/[0.08] disabled:text-slate-600 disabled:shadow-none"
          aria-label="إرسال السؤال"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ArrowUp className="h-4 w-4" strokeWidth={2.4} />
          )}
        </button>
      </div>

      <div className="flex items-center justify-between gap-3 px-2 pb-0.5 pt-0.5 text-[8.5px] text-slate-600">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <span className="h-1 w-1 shrink-0 rounded-full bg-brand/70" />
          <span className="truncate">
            {title}
            {label ? ` • ${label}` : ""}
          </span>
        </span>
        <span className="hidden shrink-0 sm:inline">Enter للإرسال · Shift+Enter لسطر جديد</span>
      </div>
    </div>
  );

  if (inline) {
    return (
      <div className="no-print sheet overflow-hidden" data-testid="book-chat">
        {header}
        {body}
        {composer}
      </div>
    );
  }

  return (
    <div className="no-print fixed inset-x-0 bottom-0 z-50 px-3 pb-3 sm:px-4 sm:pb-4">
      <div className="mx-auto w-full max-w-3xl">
        <AnimatePresence initial={false}>
          {expanded ? (
            <motion.div
              key="chat-panel"
              initial={{ opacity: 0, y: 18, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.995 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="mb-2 overflow-hidden rounded-2xl border border-white/[0.09] bg-ink-900/95 shadow-[0_30px_80px_-30px_rgba(17,27,52,0.55)] backdrop-blur-2xl"
            >
              {header}
              {body}
            </motion.div>
          ) : null}
        </AnimatePresence>
        {composer}
      </div>
    </div>
  );
}
