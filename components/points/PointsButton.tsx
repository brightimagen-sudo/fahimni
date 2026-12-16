"use client";

import { Star } from "lucide-react";
import { usePoints } from "./PointsProvider";
import { cn } from "@/lib/utils";

/** أيقونة «نقاط فَهِّمني» التي تُظهر الرصيد وتفتح المحفظة. */
export function PointsButton({ className }: { className?: string }) {
  const { summary, open } = usePoints();
  const balance = summary?.balance;
  return (
    <button
      type="button"
      onClick={open}
      aria-label={
        typeof balance === "number"
          ? `نقاط فَهِّمني: ${balance} نقطة. افتح المحفظة.`
          : "افتح محفظة نقاط فَهِّمني"
      }
      title="نقاط فَهِّمني"
      className={cn(
        "focus-ring inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-gold/35 bg-gold/[0.08] px-2.5 text-[13.5px] font-medium text-gold-light transition-colors hover:border-gold/60 hover:bg-gold/[0.14]",
        className,
      )}
    >
      <Star className="h-4 w-4 fill-current" aria-hidden="true" />
      <span className="tabular-nums">{typeof balance === "number" ? balance : "…"}</span>
      <span className="hidden sm:inline">نقطة</span>
    </button>
  );
}
