"use client";

import { useMemo, type ReactNode } from "react";
import { CheckCircle2, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { PageCard } from "./PageCard";
import { PageNav } from "./PageNav";
import { AccessBlockedNotice } from "@/components/ui/AccessBlockedNotice";
import { getStudyMode } from "@/lib/modes";
import type { PageExplanationsState } from "@/lib/usePageExplanations";
import type { ExtractedPage, StudySession } from "@/lib/types";
import { buttonStyles } from "@/lib/ui";
import { formatPageRange } from "@/lib/utils";

interface ExplanationViewProps {
  session: StudySession;
  printSignal: number;
  pagesState: PageExplanationsState;
  /** Extra controls under each page card (bookmark, note, read-aloud…) — used by library books. */
  renderPageExtras?: (item: import("@/lib/types").PageExplanation) => ReactNode;
  /** Replaces the lecture header (mode / page range) with a custom one for books. */
  heading?: ReactNode;
  /** صفحات أنهى الطالب قراءتها (للمحاضرات المرفوعة). */
  readPages?: number[];
  onToggleRead?: (pageNumber: number) => void;
  /** إرسال سؤال سريع عن صفحة معينة إلى الشات. */
  onAskPage?: (pageNumber: number) => void;
}

export function ExplanationView({
  session,
  printSignal,
  pagesState,
  renderPageExtras,
  heading,
  readPages,
  onToggleRead,
  onAskPage,
}: ExplanationViewProps) {
  const { items, doneCount, failedCount, total, running, fatalError, fatalCode } = pagesState;
  const percent = total ? Math.round((doneCount / total) * 100) : 100;
  const allDone = total > 0 && doneCount === total;
  const mode = getStudyMode(session.mode);
  const title = session.fileName.replace(/\.pdf$/i, "");

  const sourceByPage = useMemo(() => {
    const map = new Map<number, ExtractedPage>();
    for (const page of session.pages) map.set(page.pageNumber, page);
    return map;
  }, [session.pages]);

  const readCount = readPages ? items.filter((item) => readPages.includes(item.pageNumber)).length : null;

  return (
    <div className="print-area">
      <div className="print-cover print-only">
        <h1 className="text-[20pt] font-semibold leading-tight">{title}</h1>
        <p className="mt-1 text-[10pt]">
          {mode.label} — {formatPageRange(session.selectedFrom, session.selectedTo)} من {session.pageCount}
        </p>
      </div>

      <section className="no-print sheet p-5 sm:p-6">
        {heading ?? (
          <>
            <h1 className="font-display text-balance text-[1.9rem] font-bold leading-[1.5] text-white sm:text-[2.2rem]" dir="auto">
              {title}
            </h1>
            <p className="mt-1 text-[14px] leading-7 text-slate-500">
              {mode.label}. {formatPageRange(session.selectedFrom, session.selectedTo)} من {session.pageCount}.
            </p>
          </>
        )}

        <div className="mt-5" role="status" aria-live="polite">
          <div className="flex items-center justify-between gap-3 text-[14px]">
            <span className="inline-flex items-center gap-2 text-slate-300">
              {allDone ? (
                <CheckCircle2 className="h-4 w-4 text-tick" />
              ) : running ? (
                <Loader2 className="h-4 w-4 animate-spin text-brand" />
              ) : (
                <TriangleAlert className="h-4 w-4 text-pen" />
              )}
              {allDone
                ? `اكتمل الشرح: ${total} صفحة بعدد صفحات الملف`
                : running
                  ? `نشرح الصفحات واحدة تلو الأخرى: ${doneCount} من ${total}`
                  : `شُرحت ${doneCount} من ${total} صفحة`}
              {readCount !== null ? ` · أنهيت ${readCount} من ${total} صفحة` : ""}
            </span>
            <span className="font-display text-[1.1rem] text-slate-500" dir="ltr">
              {percent}%
            </span>
          </div>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/[0.1]">
            <div
              className="h-full rounded-full bg-brand transition-[width] duration-500"
              style={{ width: `${percent}%` }}
            />
          </div>
          {failedCount > 0 && !running ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[14px] text-pen-dark">
              <span>تعذّر شرح {failedCount} صفحة. بطاقاتها باقية ويمكنك إعادة المحاولة.</span>
              <button type="button" onClick={pagesState.retryFailed} className={buttonStyles("secondary", "sm")}>
                <RefreshCw className="h-3.5 w-3.5" />
                أعد الصفحات الفاشلة
              </button>
            </div>
          ) : null}
        </div>

        {fatalError ? (
          <AccessBlockedNotice
            className="mt-4"
            title="توقف الشرح"
            message={fatalError}
            code={fatalCode}
          />
        ) : null}
      </section>

      <div className="mt-3">
        <PageNav items={items} />
        <div className="space-y-3">
          {items.map((item) => (
            <PageCard
              key={item.pageNumber}
              item={item}
              source={sourceByPage.get(item.pageNumber)}
              printSignal={printSignal}
              onRetry={pagesState.retryPage}
              onRefine={pagesState.refinePage}
              readDone={readPages ? readPages.includes(item.pageNumber) : undefined}
              onToggleRead={onToggleRead ? () => onToggleRead(item.pageNumber) : undefined}
              onAsk={onAskPage}
              extras={renderPageExtras?.(item)}
            />
          ))}
        </div>
      </div>

      <p className="no-print mt-5 max-w-2xl text-[13.5px] leading-7 text-slate-500">
        أُنشئ هذا الشرح بالذكاء الاصطناعي من نص كل صفحة. قد يخطئ أو يختصر، فاجعل المحاضرة الأصلية مرجعك الأول قبل الامتحان.
      </p>
    </div>
  );
}
