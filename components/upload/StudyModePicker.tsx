"use client";

import { Check, GraduationCap, Languages, Lightbulb, type LucideIcon } from "lucide-react";
import { STUDY_MODES } from "@/lib/modes";
import type { StudyMode } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<StudyMode, LucideIcon> = {
  simple: Lightbulb,
  exam: GraduationCap,
  translation: Languages,
};

const ACCENTS = {
  emerald: {
    active: "border-brand/45 bg-brand/[0.065]",
    icon: "border-brand/25 bg-brand/10 text-brand-soft",
    check: "border-brand bg-brand text-[#FFFFFF]",
  },
  gold: {
    active: "border-gold/45 bg-gold/[0.06]",
    icon: "border-gold/25 bg-gold/10 text-gold-light",
    check: "border-gold bg-marker text-[#111B34]",
  },
  sky: {
    active: "border-sky-400/35 bg-sky-400/[0.055]",
    icon: "border-sky-400/25 bg-sky-400/10 text-sky-300",
    check: "border-sky-400 bg-sky-400 text-[#FFFFFF]",
  },
} as const;

interface StudyModePickerProps {
  value: StudyMode;
  onChange: (mode: StudyMode) => void;
  disabled?: boolean;
  /** أوضاع مسموحة (باقة الخدمتين) — كل الأوضاع إذا لم تُحدَّد. */
  allowed?: StudyMode[];
}

export function StudyModePicker({
  value,
  onChange,
  disabled = false,
  allowed,
}: StudyModePickerProps) {
  const modes = allowed ? STUDY_MODES.filter((mode) => allowed.includes(mode.id)) : STUDY_MODES;
  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <p className="text-[12px] font-medium text-slate-300">طريقة الدراسة</p>
        <span className="text-[10px] text-slate-600">اختر أسلوب الشرح</span>
      </div>

      <div
        role="radiogroup"
        aria-label="طريقة الدراسة"
        className="grid gap-2.5 sm:grid-cols-2"
      >
        {modes.map((mode) => {
          const Icon = ICONS[mode.id];
          const accent = ACCENTS[mode.accent];
          const active = value === mode.id;

          return (
            <button
              key={mode.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled}
              onClick={() => onChange(mode.id)}
              className={cn(
                "group relative flex flex-col gap-2.5 rounded-xl border p-3 text-start transition-all duration-200 disabled:opacity-50",
                active
                  ? accent.active
                  : "border-white/[0.07] bg-white/[0.018] hover:border-white/15 hover:bg-white/[0.035]",
              )}
            >
              <span className="flex w-full items-center justify-between">
                <span
                  className={cn(
                    "grid h-8 w-8 place-items-center rounded-lg border transition-colors",
                    active
                      ? accent.icon
                      : "border-white/[0.08] bg-white/[0.03] text-slate-500 group-hover:text-slate-300",
                  )}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.9} />
                </span>
                <span
                  className={cn(
                    "grid h-[18px] w-[18px] place-items-center rounded-full border transition-all",
                    active
                      ? accent.check
                      : "border-white/15 bg-transparent group-hover:border-white/25",
                  )}
                  aria-hidden="true"
                >
                  {active ? <Check className="h-2.5 w-2.5" strokeWidth={3} /> : null}
                </span>
              </span>

              <span className="block">
                <span
                  className={cn(
                    "block text-[12px] font-medium leading-5 transition-colors",
                    active ? "text-white" : "text-slate-300",
                  )}
                >
                  {mode.label}
                </span>
                <span className="mt-0.5 block text-[10px] leading-4 text-slate-500">
                  {mode.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
