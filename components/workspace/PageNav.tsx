"use client";

import { cn } from "@/lib/utils";
import type { PageExplanation } from "@/lib/types";

interface PageNavProps {
  items: PageExplanation[];
}

const DOT: Record<PageExplanation["status"], string> = {
  done: "bg-brand",
  empty: "bg-slate-600",
  pending: "bg-white/15",
  loading: "bg-gold animate-pulse",
  failed: "bg-rose-400",
};

/** Sticky strip of page chips: jump to any page card, see which ones are ready. */
export function PageNav({ items }: PageNavProps) {
  if (items.length < 2) return null;

  const jump = (pageNumber: number) => {
    document
      .getElementById(`page-${pageNumber}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <nav
      aria-label="التنقل بين الصفحات"
      className="no-print sticky top-16 z-30 -mx-1 mb-3 rounded-md border border-white/[0.14] bg-paper/95 px-2 py-2 backdrop-blur-md"
    >
      <div className="flex gap-1 overflow-x-auto pb-0.5 [scrollbar-width:thin]">
        {items.map((item) => (
          <button
            key={item.pageNumber}
            type="button"
            onClick={() => jump(item.pageNumber)}
            title={item.title ? `صفحة ${item.pageNumber} — ${item.title}` : `صفحة ${item.pageNumber}`}
            className={cn(
              "focus-ring relative inline-flex h-8 min-w-[2.25rem] shrink-0 items-center justify-center gap-1 rounded-lg border border-white/[0.06] bg-white/[0.025] px-2 font-mono text-[10px] text-slate-400 transition hover:border-white/15 hover:bg-white/[0.06] hover:text-white",
            )}
            dir="ltr"
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", DOT[item.status])} />
            {item.pageNumber}
          </button>
        ))}
      </div>
    </nav>
  );
}
