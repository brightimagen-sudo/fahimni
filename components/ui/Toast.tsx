"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastTone = "success" | "error" | "info";

interface ToastProps {
  message: string | null;
  tone?: ToastTone;
  onClose: () => void;
}

const toneStyles: Record<ToastTone, string> = {
  success: "border-brand/25 bg-ink-800/95 text-emerald-100",
  error: "border-rose-400/25 bg-ink-800/95 text-rose-100",
  info: "border-white/15 bg-ink-800/95 text-slate-100",
};

const ToneIcon = ({ tone }: { tone: ToastTone }) => {
  if (tone === "success") {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-soft" />;
  }
  if (tone === "error") {
    return <TriangleAlert className="h-4 w-4 shrink-0 text-rose-300" />;
  }
  return <Info className="h-4 w-4 shrink-0 text-sky-300" />;
};

export function Toast({ message, tone = "success", onClose }: ToastProps) {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onClose, 3600);
    return () => window.clearTimeout(timer);
  }, [message, onClose]);

  return (
    <AnimatePresence>
      {message ? (
        <motion.div
          initial={{ opacity: 0, y: -14, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.98 }}
          transition={{ duration: 0.2 }}
          className="no-print fixed inset-x-0 top-20 z-[70] flex justify-center px-4"
          role="status"
          aria-live="polite"
        >
          <div
            className={cn(
              "flex max-w-md items-center gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lift backdrop-blur-xl",
              toneStyles[tone],
            )}
          >
            <ToneIcon tone={tone} />
            <span className="leading-6">{message}</span>
            <button
              type="button"
              onClick={onClose}
              className="ms-1 rounded-md p-1 text-current/60 transition hover:bg-white/10 hover:text-current"
              aria-label="إغلاق التنبيه"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
