"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, RotateCcw, Shuffle } from "lucide-react";
import { buildFlashcards, cardsToAnki, type Flashcard } from "@/lib/cards";
import type { StudySession } from "@/lib/types";
import { buttonStyles } from "@/lib/ui";
import { cn, downloadTextFile, safeFileName } from "@/lib/utils";

interface FlashcardsViewProps {
  session: StudySession;
  /** Ready-made deck (library books). Falls back to terms parsed from the page explanations. */
  cards?: Flashcard[];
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

export function FlashcardsView({ session, cards, onNotify }: FlashcardsViewProps) {
  const all = useMemo(() => cards ?? buildFlashcards(session.pageExplanations), [cards, session.pageExplanations]);
  const [order, setOrder] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Record<string, boolean>>({});
  const [onlyMissed, setOnlyMissed] = useState(false);

  const byId = useMemo(() => new Map(all.map((card) => [card.id, card])), [all]);

  const deck: Flashcard[] = useMemo(() => {
    const base = order ? order.map((id) => byId.get(id)).filter((c): c is Flashcard => Boolean(c)) : all;
    return onlyMissed ? base.filter((card) => known[card.id] !== true) : base;
  }, [all, byId, known, onlyMissed, order]);

  useEffect(() => {
    if (index >= deck.length) setIndex(0);
  }, [deck.length, index]);

  const card = deck[index];
  const knownCount = all.filter((c) => known[c.id] === true).length;

  const go = (step: number) => {
    setFlipped(false);
    setIndex((current) => (deck.length ? (current + step + deck.length) % deck.length : 0));
  };

  const mark = (value: boolean) => {
    if (!card) return;
    setKnown((current) => ({ ...current, [card.id]: value }));
    go(1);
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
              {all.length} مصطلحًا من الصفحات المشروحة. عرفت {knownCount} منها.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => { setOrder(shuffled(all.map((c) => c.id))); setIndex(0); setFlipped(false); }} className={buttonStyles("secondary", "sm")}>
              <Shuffle className="h-3.5 w-3.5" />
              اخلط
            </button>
            <button type="button" onClick={() => { setKnown({}); setOnlyMissed(false); setIndex(0); setFlipped(false); }} className={buttonStyles("secondary", "sm")}>
              <RotateCcw className="h-3.5 w-3.5" />
              من البداية
            </button>
            <button type="button" onClick={exportAnki} className={buttonStyles("secondary", "sm")}>
              <Download className="h-3.5 w-3.5" />
              تصدير إلى Anki
            </button>
          </div>
        </div>

        <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[14px] text-slate-400">
          <input
            type="checkbox"
            checked={onlyMissed}
            onChange={(event) => { setOnlyMissed(event.target.checked); setIndex(0); setFlipped(false); }}
            className="h-4 w-4 accent-[#2F43D8]"
          />
          أرني ما لم أعرفه بعد فقط
        </label>
      </section>

      {card ? (
        <div className="mt-3">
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
              <button type="button" onClick={() => mark(false)} className={buttonStyles("secondary", "sm")}>لم أعرفها</button>
              <button type="button" onClick={() => mark(true)} className={buttonStyles("primary", "sm")}>عرفتها</button>
              <button type="button" onClick={() => go(1)} className={buttonStyles("secondary", "sm")}>التالية</button>
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-4 max-w-xl text-[15px] leading-8 text-slate-500">
          عرفت كل البطاقات. اضغط «من البداية» لتراجعها مرة أخرى.
        </p>
      )}
    </div>
  );
}
