"use client";

import { useMemo, useState } from "react";
import { Copy, Search, Volume2 } from "lucide-react";
import type { Flashcard } from "@/lib/cards";
import { normalize } from "@/lib/shelf/search";
import { speak } from "@/lib/shelf/speech";
import { buttonStyles } from "@/lib/ui";
import { copyToClipboard } from "@/lib/utils";

interface GlossaryViewProps {
  cards: Flashcard[];
  onGoToPage: (page: number) => void;
  onNotify: (message: string, tone?: "success" | "error") => void;
}

type Order = "page" | "alpha";

/** قاموس مصطلحات الكتاب: بحث، ترتيب، نطق إنجليزي، وقفزة إلى الصفحة. */
export function GlossaryView({ cards, onGoToPage, onNotify }: GlossaryViewProps) {
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<Order>("page");

  const list = useMemo(() => {
    const q = normalize(query.trim());
    const filtered = q
      ? cards.filter((card) => normalize(`${card.front} ${card.term} ${card.meaning}`).includes(q))
      : cards;
    return [...filtered].sort((a, b) =>
      order === "alpha" ? a.front.localeCompare(b.front, "en") : a.page - b.page || a.front.localeCompare(b.front, "en"),
    );
  }, [cards, order, query]);

  const copyAll = async () => {
    const text = list.map((card) => `${card.front} — ${card.term}: ${card.meaning} (ص ${card.page})`).join("\n");
    const ok = await copyToClipboard(text);
    onNotify(ok ? "نُسخت المصطلحات" : "تعذّر النسخ", ok ? "success" : "error");
  };

  return (
    <div className="space-y-4" data-testid="glossary">
      <section className="no-print sheet p-5 sm:p-6">
        <h2 className="font-display text-[1.6rem] font-bold leading-snug text-slate-100">مصطلحات الكتاب</h2>
        <p className="mt-1 text-[14px] leading-7 text-slate-500">
          {cards.length} مصطلحًا بالإنجليزية والعربية مع معناها ورقم صفحتها. اضغط رقم الصفحة للقفز إلى شرحها.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="relative min-w-[12rem] flex-1 sm:max-w-sm">
            <span className="sr-only">ابحث في المصطلحات</span>
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="ابحث بالعربية أو الإنجليزية…"
              className="focus-ring h-10 w-full rounded-md border border-white/20 bg-sheet ps-10 pe-3 text-[14px] text-slate-100 placeholder:text-slate-600 focus:border-brand"
            />
          </label>
          <div className="inline-flex overflow-hidden rounded-md border border-white/20" role="group" aria-label="ترتيب المصطلحات">
            {([
              ["page", "حسب الصفحة"],
              ["alpha", "A–Z"],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={order === id}
                onClick={() => setOrder(id)}
                className={`focus-ring h-10 px-3 text-[13.5px] ${order === id ? "bg-brand text-sheet" : "bg-sheet text-slate-300 hover:bg-ink-900"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <button type="button" onClick={copyAll} className={buttonStyles("secondary", "sm")}>
            <Copy className="h-4 w-4" />
            نسخ
          </button>
        </div>
      </section>

      {list.length === 0 ? (
        <p className="sheet p-5 text-[14.5px] leading-8 text-slate-500" role="status">
          {cards.length === 0 ? "لا توجد مصطلحات مسجّلة في هذا الكتاب بعد." : "لا يوجد مصطلح يطابق بحثك."}
        </p>
      ) : (
        <ul className="sheet divide-y divide-dashed divide-white/[0.16] overflow-hidden">
          {list.map((card) => (
            <li key={card.id} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <span className="font-display text-[1.25rem] font-bold text-white" dir="ltr">
                    {card.front}
                  </span>
                  {card.term && card.term !== card.front ? (
                    <span className="text-[15px] font-medium text-brand" dir="auto">
                      {card.term}
                    </span>
                  ) : null}
                </p>
                <p className="mt-1 text-[14.5px] leading-8 text-slate-300" dir="auto">
                  {card.meaning}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {/^[\x00-\x7F]+$/.test(card.front) ? (
                  <button
                    type="button"
                    onClick={() => speak(card.front, { lang: "en-US", rate: 0.9 })}
                    className="focus-ring grid h-8 w-8 place-items-center rounded-md text-slate-500 hover:bg-white/[0.06] hover:text-white"
                    aria-label={`انطق ${card.front}`}
                    title="النطق"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => onGoToPage(card.page)}
                  className="focus-ring rounded-md border border-white/20 px-2 py-1 text-[12.5px] text-slate-400 hover:border-brand hover:text-brand"
                  aria-label={`اذهب إلى الصفحة ${card.page}`}
                >
                  ص {card.page}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
