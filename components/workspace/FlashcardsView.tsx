"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarCheck2, Download, RotateCcw, Shuffle } from "lucide-react";
import { buildFlashcards, cardsToAnki, type Flashcard } from "@/lib/cards";
import { useShelfState } from "@/lib/shelf/store";
import { formatDue, isSrsDue, srsCardKey, summarizeSrs, type SrsGrade } from "@/lib/srs";
import type { StudySession } from "@/lib/types";
import { buttonStyles } from "@/lib/ui";
import { cn, downloadTextFile, safeFileName } from "@/lib/utils";

interface FlashcardsViewProps {
  session: StudySession;
  /** Ready-made deck (library books). Falls back to terms parsed from the page explanations. */
  cards?: Flashcard[];
  /** يعرّف دفتر البطاقات لحفظ جدول المراجعة: book:<id> أو lecture:<hash>. */
  srsScope?: string;
  onNotify: (message: string, tone?: "success" | "error") => void;
}

function shuffled<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const GRADE_LABELS: Record<SrsGrade, string> = {
  again: "لم أعرفها",
  hard: "صعبة",
  good: "عرفت",
  easy: "سهلة",
};

export function FlashcardsView({ session, cards, srsScope, onNotify }: FlashcardsViewProps) {
  const shelf = useShelfState();
  const all = useMemo(() => cards ?? buildFlashcards(session.pageExplanations), [cards, session.pageExplanations]);
  const [order, setOrder] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Record<string, boolean>>({});
  const [onlyMissed, setOnlyMissed] = useState(false);
  const [review, setReview] = useState<{ ids: string[]; done: number } | null>(null);

  const byId = useMemo(() => new Map(all.map((card) => [card.id, card])), [all]);
  const deckState = srsScope ? shelf.state.srs[srsScope] : undefined;
  const summary = useMemo(() => summarizeSrs(all, deckState), [all, deckState]);
  const dueIds = useMemo(
    () => all.filter((card) => isSrsDue(deckState?.[srsCardKey(card)])).map((card) => card.id),
    [all, deckState],
  );

  const deck: Flashcard[] = useMemo(() => {
    if (review) {
      return review.ids.map((id) => byId.get(id)).filter((card): card is Flashcard => Boolean(card));
    }
    const base = order ? order.map((id) => byId.get(id)).filter((c): c is Flashcard => Boolean(c)) : all;
    return onlyMissed ? base.filter((card) => known[card.id] !== true) : base;
  }, [all, byId, known, onlyMissed, order, review]);

  useEffect(() => {
    if (index >= deck.length) setIndex(0);
  }, [deck.length, index]);

  const card = deck[index];
  const knownCount = all.filter((c) => known[c.id] === true).length;
  const reviewDone = Boolean(review && review.done >= review.ids.length);

  const go = (step: number) => {
    setFlipped(false);
    setIndex((current) => (deck.length ? (current + step + deck.length) % deck.length : 0));
  };

  const startReview = () => {
    if (dueIds.length === 0) {
      onNotify(
        summary.nextDue
          ? `ما في بطاقات مستحقة الآن. أقرب موعد مراجعة: ${formatDue(summary.nextDue)}`
          : "ما في بطاقات مستحقة الآن.",
      );
      return;
    }
    setReview({ ids: dueIds, done: 0 });
    setKnown({});
    setOnlyMissed(false);
    setOrder(null);
    setIndex(0);
    setFlipped(false);
  };

  const grade = (value: SrsGrade) => {
    if (!card) return;
    if (srsScope) shelf.reviewCard(srsScope, srsCardKey(card), value);
    setKnown((current) => ({ ...current, [card.id]: value === "good" || value === "easy" }));
    if (review) setReview((current) => (current ? { ...current, done: current.done + 1 } : current));
    go(1);
  };

  const resetEverything = () => {
    setKnown({});
    setOnlyMissed(false);
    setOrder(null);
    setReview(null);
    setIndex(0);
    setFlipped(false);
  };

  const resetSchedule = () => {
    if (!srsScope) return;
    if (!window.confirm("إعادة جدولة كل بطاقات هذا الدفتر؟ سيُمسح تاريخ المراجعة وتعود كل البطاقات جديدة.")) return;
    shelf.resetSrs(srsScope);
    resetEverything();
    onNotify("أُعيدت جدولة البطاقات — كلها جديدة من اليوم.");
  };

  const exportAnki = () => {
    downloadTextFile(`${safeFileName(session.fileName.replace(/\.pdf$/i, "") || "fahimni")}-anki.txt`, cardsToAnki(all));
    onNotify("نُزّل ملف Anki: استورده من File ثم Import واختر الفاصل Tab");
  };

  if (all.length === 0) {
    return (
      <section className="sheet p-6">
        <h2 className="font-display text-[1.6rem] font-bold text-white">بطاقات المراجعة</h2>
        <p className="mt-2 max-w-xl text-[15px] leading-8 text-slate-500">
          تُبنى البطاقات من مصطلحات كل صفحة بعد شرحها. ستظهر هنا فور ظهور أول مصطلح في الشرح.
        </p>
      </section>
    );
  }

  return (
    <div>
      <section className="sheet p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.6rem] font-bold text-white">بطاقات المراجعة</h2>
            <p className="mt-1 text-[14.5px] leading-7 text-slate-500">
              {all.length} مصطلحًا من الصفحات المشروحة. عرفت {knownCount} منها في هذه الجلسة.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setReview(null);
                setOrder(shuffled(all.map((c) => c.id)));
                setIndex(0);
                setFlipped(false);
              }}
              className={buttonStyles("secondary", "sm")}
            >
              <Shuffle className="h-3.5 w-3.5" />
              اخلط
            </button>
            <button type="button" onClick={resetEverything} className={buttonStyles("secondary", "sm")}>
              <RotateCcw className="h-3.5 w-3.5" />
              من البداية
            </button>
            <button type="button" onClick={exportAnki} className={buttonStyles("secondary", "sm")}>
              <Download className="h-3.5 w-3.5" />
              تصدير إلى Anki
            </button>
          </div>
        </div>

        {srsScope ? (
          <>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-white/10 bg-paper/50 px-3 py-2">
                <p className="text-[12.5px] text-slate-500">مستحقة الآن</p>
                <p className="text-xl font-semibold text-white">{summary.due}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-paper/50 px-3 py-2">
                <p className="text-[12.5px] text-slate-500">جديدة</p>
                <p className="text-xl font-semibold text-white">{summary.newCount}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-paper/50 px-3 py-2">
                <p className="text-[12.5px] text-slate-500">متقنة</p>
                <p className="text-xl font-semibold text-white">{summary.mastered}</p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" onClick={startReview} className={buttonStyles(summary.due > 0 ? "primary" : "secondary", "md")}>
                <CalendarCheck2 className="h-4 w-4" />
                ابدأ مراجعة اليوم ({summary.due})
              </button>
              {summary.due === 0 && summary.nextDue ? (
                <span className="text-[13.5px] text-slate-500">أقرب مراجعة قادمة: {formatDue(summary.nextDue)}</span>
              ) : null}
              <button
                type="button"
                onClick={resetSchedule}
                className="focus-ring text-[13px] text-slate-500 underline underline-offset-4 hover:text-white"
              >
                إعادة جدولة البطاقات
              </button>
            </div>
            <p className="mt-2 text-[13px] leading-6 text-slate-500">
              «لم أعرفها» تعيد البطاقة بعد 10 دقائق، و«عرفت» تجدولها غدًا ثم 3 أيام ثم أطول تدريجيًا. كل تقييم
              يُحفظ في متصفحك.
            </p>
          </>
        ) : null}

        <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[14px] text-slate-400">
          <input
            type="checkbox"
            checked={onlyMissed}
            onChange={(event) => {
              setOnlyMissed(event.target.checked);
              setReview(null);
              setIndex(0);
              setFlipped(false);
            }}
            className="h-4 w-4 accent-[#2F43D8]"
          />
          أرني ما لم أعرفه بعد فقط
        </label>
      </section>

      {reviewDone ? (
        <section className="sheet mt-3 p-6 text-center">
          <h3 className="font-display text-[1.5rem] font-bold text-white">خلصت مراجعة اليوم 🎉</h3>
          <p className="mt-2 text-[14.5px] leading-8 text-slate-500">
            راجعت {review?.ids.length ?? 0} بطاقة. {summary.nextDue ? `أقرب مراجعة قادمة: ${formatDue(summary.nextDue)}.` : ""}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={resetEverything} className={buttonStyles("secondary", "sm")}>
              ادرس كل البطاقات
            </button>
            <button type="button" onClick={startReview} className={buttonStyles("primary", "sm")}>
              ابدأ مراجعة جديدة
            </button>
          </div>
        </section>
      ) : card ? (
        <div className="mt-3">
          {review ? (
            <p className="mb-2 text-[13.5px] text-slate-500">
              مراجعة اليوم: {review.done} من {review.ids.length}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => setFlipped((value) => !value)}
            aria-label={flipped ? "اقلب البطاقة إلى المصطلح" : "اقلب البطاقة لترى المعنى"}
            className={cn(
              "sheet ruled focus-ring block w-full text-start transition-colors",
              flipped ? "bg-ink-900" : "bg-sheet",
            )}
            style={{ "--margin": "3.6rem" } as React.CSSProperties}
          >
            <span className="grid min-h-[16rem] grid-cols-[3.6rem_minmax(0,1fr)]">
              <span className="pt-4 text-center font-display text-[1.7rem] font-bold leading-none text-pen">{card.page}</span>
              <span className="flex flex-col justify-center px-5 py-8">
                {flipped ? (
                  <>
                    <span className="font-display text-[1.7rem] font-bold leading-snug text-brand-soft">{card.term}</span>
                    <span className="mt-3 text-[17px] leading-9 text-slate-200">{card.meaning}</span>
                  </>
                ) : (
                  <>
                    <span dir="auto" className="text-[1.9rem] font-semibold leading-snug text-white">{card.front}</span>
                    <span className="mt-3 text-[13.5px] text-slate-500">اضغط لترى المعنى</span>
                  </>
                )}
              </span>
            </span>
          </button>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[14px] text-slate-500" dir="ltr">
              {index + 1} / {deck.length}
            </span>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => go(-1)} className={buttonStyles("secondary", "sm")}>السابقة</button>
              {flipped ? (
                <>
                  <button type="button" onClick={() => grade("again")} className={buttonStyles("secondary", "sm")}>
                    {GRADE_LABELS.again}
                  </button>
                  <button type="button" onClick={() => grade("hard")} className={buttonStyles("secondary", "sm")}>
                    {GRADE_LABELS.hard}
                  </button>
                  <button type="button" onClick={() => grade("good")} className={buttonStyles("primary", "sm")}>
                    {GRADE_LABELS.good}
                  </button>
                  <button type="button" onClick={() => grade("easy")} className={buttonStyles("secondary", "sm")}>
                    {GRADE_LABELS.easy}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => setFlipped(true)} className={buttonStyles("primary", "sm")}>
                    أظهر الإجابة
                  </button>
                  <button type="button" onClick={() => go(1)} className={buttonStyles("secondary", "sm")}>التالية</button>
                </>
              )}
            </div>
          </div>

          {srsScope && deckState?.[srsCardKey(card)] ? (
            <p className="mt-2 text-[13px] text-slate-500">
              مراجعات ناجحة: {deckState[srsCardKey(card)].reps} · تعثّرت: {deckState[srsCardKey(card)].lapses}
              {deckState[srsCardKey(card)].lastReviewed
                ? ` · آخر مراجعة: ${formatDue(deckState[srsCardKey(card)].lastReviewed)}`
                : ""}
              {" "}· القادمة: {formatDue(deckState[srsCardKey(card)].due) || "—"}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="mt-4 max-w-xl text-[15px] leading-8 text-slate-500">
          {onlyMissed
            ? "عرفت كل البطاقات. اضغط «من البداية» لتراجعها مرة أخرى."
            : "ما في بطاقات في هذه القائمة الآن."}
        </p>
      )}
    </div>
  );
}
