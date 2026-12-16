"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Circle,
  FileText,
  ImageOff,
  Loader2,
  MessageCircleQuestion,
  RefreshCw,
} from "lucide-react";
import { MarkdownContent } from "./MarkdownContent";
import { buttonStyles } from "@/lib/ui";
import { cn } from "@/lib/utils";
import type { ExtractedPage, PageExplanation } from "@/lib/types";
import type { RefineKind } from "@/lib/usePageExplanations";

const REFINE_ACTIONS: Array<{ kind: RefineKind; label: string }> = [
  { kind: "simpler", label: "اشرحها أبسط" },
  { kind: "deeper", label: "اشرحها أعمق" },
  { kind: "example", label: "أعطني مثالًا" },
  { kind: "wrong", label: "الشرح غير صحيح" },
];

interface PageCardProps {
  item: PageExplanation;
  source?: ExtractedPage;
  printSignal: number;
  onRetry: (pageNumber: number) => void;
  onRefine: (pageNumber: number, kind: RefineKind) => void;
  /** هل أنهى الطالب قراءة هذه الصفحة؟ (للمحاضرات المرفوعة) */
  readDone?: boolean;
  onToggleRead?: () => void;
  /** سؤال المساعد عن هذه الصفحة تحديدًا. */
  onAsk?: (pageNumber: number) => void;
  extras?: ReactNode;
}

/** One sheet per PDF page: the page number sits in the red margin, the notes to its side. */
export function PageCard({
  item,
  source,
  printSignal,
  onRetry,
  onRefine,
  readDone = false,
  onToggleRead,
  onAsk,
  extras,
}: PageCardProps) {
  const [open, setOpen] = useState(true);
  const [showSource, setShowSource] = useState(false);
  const contentId = `page-content-${item.pageNumber}`;
  const done = item.status === "done";

  useEffect(() => {
    if (printSignal > 0) {
      setOpen(true);
      setShowSource(false);
    }
  }, [printSignal]);

  const title =
    item.status === "done"
      ? item.title
      : item.status === "loading"
        ? "نشرح هذه الصفحة الآن"
        : item.status === "pending"
          ? "في الانتظار"
          : item.status === "failed"
            ? "تعذّر شرح هذه الصفحة"
            : item.title;

  return (
    <section
      id={`page-${item.pageNumber}`}
      className={cn(
        "sheet ruled section-card scroll-mt-32 overflow-hidden",
        (item.status === "pending" || item.status === "empty") && "bg-ink-900/60",
      )}
      style={{ "--margin": "3.6rem" } as React.CSSProperties}
    >
      <div className="grid grid-cols-[3.6rem_minmax(0,1fr)]">
        <div
          className={cn(
            "pt-4 text-center font-display text-[1.7rem] font-bold leading-none",
            item.status === "failed" ? "text-pen-dark" : "text-pen",
          )}
          aria-hidden="true"
        >
          {item.pageNumber}
        </div>

        <div className="min-w-0">
          <h2 className="m-0">
            <button
              type="button"
              onClick={() => done && setOpen((value) => !value)}
              aria-expanded={done ? open : undefined}
              aria-controls={done ? contentId : undefined}
              disabled={!done}
              className="section-header focus-ring flex w-full items-center gap-3 px-4 py-4 text-start enabled:hover:bg-ink-900/70"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-slate-500">صفحة {item.pageNumber}</span>
                <span
                  className={cn(
                    "block text-[17px] font-semibold leading-8",
                    done ? "text-white" : "text-slate-500",
                  )}
                >
                  {title}
                </span>
              </span>
              {item.status === "loading" ? (
                <Loader2 className="no-print h-4 w-4 shrink-0 animate-spin text-brand" />
              ) : null}
              {done ? (
                <ChevronDown
                  className={cn(
                    "no-print h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200",
                    open && "rotate-180",
                  )}
                />
              ) : null}
            </button>
          </h2>

          {item.status === "pending" || item.status === "loading" ? (
            <div className="no-print space-y-2.5 px-4 pb-5" aria-hidden="true">
              <div className="h-2.5 w-11/12 animate-pulse rounded bg-white/[0.07]" />
              <div className="h-2.5 w-3/4 animate-pulse rounded bg-white/[0.06]" />
              <div className="h-2.5 w-5/6 animate-pulse rounded bg-white/[0.05]" />
            </div>
          ) : null}

          {item.status === "empty" ? (
            <p className="flex items-start gap-2.5 px-4 pb-5 text-[14px] leading-7 text-slate-500">
              <ImageOff className="mt-1.5 h-4 w-4 shrink-0" />
              {item.content}
            </p>
          ) : null}

          {item.status === "failed" ? (
            <div className="flex flex-col gap-3 px-4 pb-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-2 text-[14px] leading-7 text-pen-dark">
                <AlertTriangle className="mt-1.5 h-4 w-4 shrink-0" />
                {item.error || "حدث خطأ أثناء شرح هذه الصفحة."}
              </p>
              <button
                type="button"
                onClick={() => onRetry(item.pageNumber)}
                className={buttonStyles("secondary", "sm", "no-print shrink-0")}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                أعد المحاولة
              </button>
            </div>
          ) : null}

          {done && open ? (
            <div id={contentId} className="print-section-content px-4 pb-5">
              <MarkdownContent content={item.content} />

              {item.error ? (
                <p className="no-print mt-3 text-[13.5px] leading-7 text-pen-dark" role="status">
                  {item.error}
                </p>
              ) : null}

              <div className="no-print mt-4 flex flex-wrap gap-2" role="group" aria-label={`أدوات وتحسين شرح الصفحة ${item.pageNumber}`}>
                {onToggleRead ? (
                  <button
                    type="button"
                    onClick={onToggleRead}
                    aria-pressed={readDone}
                    className={cn(
                      "focus-ring inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-[13.5px] transition-colors",
                      readDone
                        ? "border-tick bg-[#E6F4EC] text-[#0F5132]"
                        : "border-white/20 bg-sheet text-slate-300 hover:border-brand hover:text-white",
                    )}
                  >
                    {readDone ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
                    {readDone ? "أنهيت هذه الصفحة" : "أنهيت الصفحة"}
                  </button>
                ) : null}
                {onAsk ? (
                  <button
                    type="button"
                    onClick={() => onAsk(item.pageNumber)}
                    className="focus-ring inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-sheet px-3 py-1.5 text-[13.5px] text-slate-300 transition-colors hover:border-brand hover:text-white"
                  >
                    <MessageCircleQuestion className="h-4 w-4" />
                    اسأل عن هذه الصفحة
                  </button>
                ) : null}
                {REFINE_ACTIONS.map((action) => (
                  <button
                    key={action.kind}
                    type="button"
                    onClick={() => onRefine(item.pageNumber, action.kind)}
                    className="focus-ring rounded-md border border-white/[0.2] bg-sheet px-3 py-1.5 text-[13.5px] text-slate-300 transition-colors hover:border-brand hover:text-white"
                  >
                    {action.label}
                  </button>
                ))}
              </div>

              {extras ? <div className="no-print mt-4">{extras}</div> : null}

              {source?.text ? (
                <div className="no-print mt-5 border-t border-dashed border-white/[0.2] pt-3">
                  <button
                    type="button"
                    onClick={() => setShowSource((value) => !value)}
                    aria-expanded={showSource}
                    className="focus-ring inline-flex items-center gap-1.5 rounded-md text-[13.5px] text-slate-500 transition hover:text-white"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    {showSource ? "أخفِ نص الصفحة الأصلي" : "اعرض نص الصفحة الأصلي"}
                  </button>
                  {showSource ? (
                    <pre
                      dir="auto"
                      className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-white/[0.14] bg-ink-900 p-4 font-sans text-[13.5px] leading-7 text-slate-300"
                    >
                      {source.text}
                    </pre>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
