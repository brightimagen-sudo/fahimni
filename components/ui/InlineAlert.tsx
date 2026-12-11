import type { ReactNode } from "react";
import {
  CheckCircle2,
  Info,
  OctagonAlert,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type AlertTone = "info" | "warning" | "error" | "success";

interface InlineAlertProps {
  tone?: AlertTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

const TONES: Record<AlertTone, { wrapper: string; icon: string; title: string }> = {
  info: {
    wrapper: "border-sky-400/20 bg-sky-400/[0.055]",
    icon: "text-sky-300",
    title: "text-sky-100",
  },
  warning: {
    wrapper: "border-gold/20 bg-gold/[0.055]",
    icon: "text-gold-light",
    title: "text-amber-100",
  },
  error: {
    wrapper: "border-rose-400/20 bg-rose-400/[0.055]",
    icon: "text-rose-300",
    title: "text-rose-100",
  },
  success: {
    wrapper: "border-brand/20 bg-brand/[0.055]",
    icon: "text-brand-soft",
    title: "text-emerald-100",
  },
};

const ICONS: Record<AlertTone, LucideIcon> = {
  info: Info,
  warning: TriangleAlert,
  error: OctagonAlert,
  success: CheckCircle2,
};

export function InlineAlert({
  tone = "info",
  title,
  children,
  className,
}: InlineAlertProps) {
  const style = TONES[tone];
  const Icon = ICONS[tone];

  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-xl border p-3 text-[11px] leading-5",
        style.wrapper,
        className,
      )}
      role={tone === "error" ? "alert" : "status"}
    >
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", style.icon)} />
      <div className="min-w-0">
        {title ? <p className={cn("mb-0.5 font-medium", style.title)}>{title}</p> : null}
        <div className="text-slate-400/90">{children}</div>
      </div>
    </div>
  );
}
