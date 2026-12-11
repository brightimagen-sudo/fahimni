"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Layers, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { inputStyles } from "@/lib/ui";

type RangeMode = "all" | "custom";

interface PageRangePickerProps {
  pageCount: number;
  rangeMode: RangeMode;
  from: string;
  to: string;
  selectedCount: number;
  invalid?: boolean;
  onRangeModeChange: (mode: RangeMode) => void;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
}

export function PageRangePicker({
  pageCount,
  rangeMode,
  from,
  to,
  selectedCount,
  invalid = false,
  onRangeModeChange,
  onFromChange,
  onToChange,
}: PageRangePickerProps) {
  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <p className="text-[12px] font-medium text-slate-300">نطاق الصفحات</p>
        <span className="font-mono text-[10px] text-slate-600">
          {selectedCount} / {pageCount} pages
        </span>
      </div>

      <div className="rounded-xl border border-white/[0.07] bg-ink-950/35 p-2.5">
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-ink-950/60 p-1">
          <button
            type="button"
            onClick={() => onRangeModeChange("all")}
            className={cn(
              "focus-ring flex h-8 items-center justify-center gap-1.5 rounded-md text-[11px] font-medium transition-all",
              rangeMode === "all"
                ? "bg-white/[0.08] text-white shadow-sm"
                : "text-slate-500 hover:text-slate-300",
            )}
            aria-pressed={rangeMode === "all"}
          >
            <Layers className="h-3.5 w-3.5" />
            كامل المحاضرة
          </button>
          <button
            type="button"
            onClick={() => onRangeModeChange("custom")}
            className={cn(
              "focus-ring flex h-8 items-center justify-center gap-1.5 rounded-md text-[11px] font-medium transition-all",
              rangeMode === "custom"
                ? "bg-white/[0.08] text-white shadow-sm"
                : "text-slate-500 hover:text-slate-300",
            )}
            aria-pressed={rangeMode === "custom"}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            نطاق محدد
          </button>
        </div>

        <AnimatePresence initial={false}>
          {rangeMode === "custom" ? (
            <motion.div
              key="custom-range"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 px-0.5 pb-0.5 pt-3">
                <label className="block">
                  <span className="mb-1.5 block text-[10px] text-slate-500">من صفحة</span>
                  <input
                    type="number"
                    min={1}
                    max={pageCount}
                    inputMode="numeric"
                    value={from}
                    onChange={(event) => onFromChange(event.target.value)}
                    className={cn(
                      inputStyles,
                      "h-9 px-2 py-1 text-center text-xs",
                      invalid && "border-rose-400/40 focus:border-rose-400/70",
                    )}
                    aria-invalid={invalid}
                    aria-label="من صفحة"
                  />
                </label>
                <span className="pb-2 text-[10px] text-slate-600">إلى</span>
                <label className="block">
                  <span className="mb-1.5 block text-[10px] text-slate-500">صفحة</span>
                  <input
                    type="number"
                    min={1}
                    max={pageCount}
                    inputMode="numeric"
                    value={to}
                    onChange={(event) => onToChange(event.target.value)}
                    className={cn(
                      inputStyles,
                      "h-9 px-2 py-1 text-center text-xs",
                      invalid && "border-rose-400/40 focus:border-rose-400/70",
                    )}
                    aria-invalid={invalid}
                    aria-label="إلى صفحة"
                  />
                </label>
              </div>
              {invalid ? (
                <p className="px-1 pb-1 pt-2 text-[10px] text-rose-300">
                  أدخل نطاقًا صحيحًا بين الصفحة ١ و{pageCount}.
                </p>
              ) : (
                <p className="px-1 pb-1 pt-2 text-[10px] text-slate-600">
                  سيُشرح المحتوى من الصفحة {from || "١"} إلى {to || pageCount}.
                </p>
              )}
            </motion.div>
          ) : (
            <p className="px-1 pb-0.5 pt-2.5 text-[10px] leading-5 text-slate-600">
              سيتم تحليل المحاضرة كاملة، وقد يُختصر النص تلقائيًا إذا كان طويلًا جدًا.
            </p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
