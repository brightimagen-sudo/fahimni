type ButtonVariant = "primary" | "secondary" | "ghost" | "gold" | "danger";
type ButtonSize = "sm" | "md" | "lg";

export function buttonStyles(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  extra = "",
): string {
  const base =
    "focus-ring inline-flex select-none items-center justify-center gap-2 rounded-md font-medium transition-all duration-200 disabled:pointer-events-none disabled:opacity-45";

  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-brand text-[#FFFFFF] shadow-[0_8px_22px_-12px_rgba(47,67,216,0.85)] hover:bg-brand-light active:translate-y-px",
    secondary:
      "border border-white/20 bg-sheet text-slate-200 hover:border-white/40 hover:bg-ink-900 active:translate-y-px",
    ghost:
      "text-slate-400 hover:bg-white/[0.06] hover:text-white active:translate-y-px",
    gold:
      "border border-gold/40 bg-marker text-[#111B34] hover:bg-marker-soft active:translate-y-px",
    danger:
      "border border-rose-400/30 bg-rose-500/[0.07] text-rose-300 hover:bg-rose-500/[0.12]",
  };

  const sizes: Record<ButtonSize, string> = {
    sm: "h-9 gap-1.5 rounded-md px-3 text-[13px]",
    md: "h-11 px-4 text-sm",
    lg: "h-12 px-6 text-sm sm:h-[3.25rem] sm:text-[0.95rem]",
  };

  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`.trim();
}

export const inputStyles =
  "focus-ring w-full rounded-md border border-white/20 bg-sheet px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 transition-colors focus:border-brand";

export const cardHover =
  "transition-all duration-300 hover:-translate-y-0.5 hover:border-white/15 hover:bg-white/[0.035]";
