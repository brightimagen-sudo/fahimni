"use client";

import { useMemo } from "react";
import { CalendarDays, CheckCircle2, Printer } from "lucide-react";
import { MarkdownContent } from "./MarkdownContent";
import { bookProgressPercent, type ShelfStore } from "@/lib/shelf/store";
import type { BookFile } from "@/lib/shelf/types";
import { buttonStyles } from "@/lib/ui";
import { cn } from "@/lib/utils";

interface BookSummaryViewProps {
  book: BookFile;
  store: ShelfStore;
  onGoToPage: (page: number) => void;
  onGoToTab: (tab: "exam" | "cards" | "glossary") => void;
}

function chunk(pages: number[], days: number): number[][] {
  const size = Math.ceil(pages.length / days);
  const result: number[][] = [];
  for (let i = 0; i < pages.length; i += size) result.push(pages.slice(i, i + size));
  return result;
}

/** ملخص الكتاب: أهم النقاط، الملخص السريع، وخطة مذاكرة تتتبع تقدمك. */
export function BookSummaryView({ book, store, onGoToPage, onGoToTab }: BookSummaryViewProps) {
  const meta = book.meta;
  const pages = useMemo(() => book.pages.map((page) => page.pageNumber).sort((a, b) => a - b), [book.pages]);
  const progress = store.state.progress[meta.id];
  const read = useMemo(() => new Set(progress?.read ?? []), [progress?.read]);
  const percent = bookProgressPercent(progress, pages.length);
  const planDays = pages.length >= 14 ? 7 : pages.length >= 6 ? 3 : 1;
  const plan = useMemo(() => (pages.length ? chunk(pages, planDays) : []), [pages, planDays]);
  const focusMinutes = Math.round((progress?.focusSeconds ?? 0) / 60);

  return (
    <div className="print-area space-y-4" data-testid="book-summary">
      <section className="sheet p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13.5px] text-slate-500">{meta.subject}</p>
            <h1 className="font-display text-balance text-[1.9rem] font-bold leading-[1.5] text-white sm:text-[2.2rem]" dir="auto">
              {meta.title}
            </h1>
            {meta.titleEn ? (
              <p className="text-[14.5px] text-slate-500" dir="ltr" style={{ textAlign: "start" }}>
                {meta.titleEn}
              </p>
            ) : null}
          </div>
          <button type="button" onClick={() => window.print()} className={buttonStyles("secondary", "sm", "no-print")}>
            <Printer className="h-4 w-4" />
            اطبع الملخص
          </button>
        </div>
        <p className="mt-3 max-w-2xl text-[15.5px] leading-9 text-slate-300">{meta.description}</p>

        <div className="no-print mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "تقدّمك", value: `${percent}%` },
            { label: "صفحات أنهيتها", value: `${read.size}/${pages.length}` },
            { label: "أفضل اختبار", value: progress?.quizBest ? `${progress.quizBest.correct}/${progress.quizBest.total}` : "—" },
            { label: "دقائق تركيز", value: String(focusMinutes) },
          ].map((item) => (
            <div key={item.label} className="rounded-md border border-dashed border-white/[0.2] px-3 py-2.5">
              <p className="font-display text-[1.5rem] font-bold leading-tight text-white" dir="ltr" style={{ textAlign: "start" }}>
                {item.value}
              </p>
              <p className="text-[12.5px] text-slate-500">{item.label}</p>
            </div>
          ))}
        </div>
      </section>

      {book.keyPoints.length > 0 ? (
        <section className="sheet p-5 sm:p-6">
          <h2 className="font-display text-[1.45rem] font-bold text-slate-100">أهم النقاط</h2>
          <ol className="mt-3 space-y-2">
            {book.keyPoints.map((point, index) => (
              <li key={point} className="flex items-start gap-3 text-[15px] leading-8 text-slate-300">
                <span className="mt-1.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-marker font-display text-[13px] font-bold text-[#111B34]">
                  {index + 1}
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {book.summary.trim() ? (
        <section className="sheet p-5 sm:p-6">
          <h2 className="font-display text-[1.45rem] font-bold text-slate-100">الملخص السريع للمراجعة</h2>
          <MarkdownContent content={book.summary} className="mt-3" />
        </section>
      ) : null}

      {plan.length > 0 ? (
        <section className="no-print sheet p-5 sm:p-6">
          <h2 className="flex items-center gap-2 font-display text-[1.45rem] font-bold text-slate-100">
            <CalendarDays className="h-5 w-5 text-brand" />
            خطة مذاكرة مقترحة ({plan.length === 1 ? "جلسة واحدة" : `${plan.length} أيام`})
          </h2>
          <ul className="mt-3 space-y-2">
            {plan.map((group, index) => {
              const done = group.every((page) => read.has(page));
              return (
                <li
                  key={group[0]}
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-2 rounded-md border px-3.5 py-2.5",
                    done ? "border-tick/50 bg-[#EEF8F2]" : "border-white/[0.18]",
                  )}
                >
                  <span className="flex items-center gap-2 text-[15px] text-slate-200">
                    {done ? <CheckCircle2 className="h-4 w-4 text-tick" /> : <span className="h-4 w-4 rounded-full border border-white/30" />}
                    {plan.length === 1 ? "الكتاب كله" : `اليوم ${index + 1}`} · صفحات {group[0]}
                    {group.length > 1 ? `–${group[group.length - 1]}` : ""}
                  </span>
                  <button type="button" onClick={() => onGoToPage(group[0])} className="text-[13.5px] text-brand underline underline-offset-4">
                    اذهب إليها
                  </button>
                </li>
              );
            })}
            <li className="rounded-md border border-dashed border-white/[0.2] px-3.5 py-2.5 text-[14.5px] leading-8 text-slate-400">
              ثم راجع{" "}
              <button type="button" onClick={() => onGoToTab("glossary")} className="text-brand underline underline-offset-4">المصطلحات</button>
              ، وحوّلها إلى{" "}
              <button type="button" onClick={() => onGoToTab("cards")} className="text-brand underline underline-offset-4">بطاقات</button>
              ، واختم بـ{" "}
              <button type="button" onClick={() => onGoToTab("exam")} className="text-brand underline underline-offset-4">الاختبار</button>.
            </li>
          </ul>
        </section>
      ) : null}
    </div>
  );
}
