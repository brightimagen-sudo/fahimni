"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { cn } from "@/lib/utils";

const FOCUS_SECONDS = 25 * 60;

interface FocusTimerProps {
  /** يُستدعى عند اكتمال جلسة تركيز كاملة (بالثواني). */
  onComplete: (seconds: number) => void;
}

function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [0, 0.28].forEach((delay) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + delay + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.26);
    });
    window.setTimeout(() => void ctx.close(), 900);
  } catch {
    // الصوت غير متاح
  }
}

/** مؤقّت تركيز ٢٥ دقيقة (بومودورو) داخل شريط الكتاب. */
export function FocusTimer({ onComplete }: FocusTimerProps) {
  const [remaining, setRemaining] = useState(FOCUS_SECONDS);
  const [running, setRunning] = useState(false);
  const endAt = useRef(0);
  const doneRef = useRef(onComplete);
  doneRef.current = onComplete;

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const left = Math.max(0, Math.round((endAt.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) {
        setRunning(false);
        setRemaining(FOCUS_SECONDS);
        beep();
        doneRef.current(FOCUS_SECONDS);
      }
    };
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [running]);

  const toggle = () => {
    if (running) {
      setRunning(false);
      return;
    }
    endAt.current = Date.now() + remaining * 1000;
    setRunning(true);
  };

  const reset = () => {
    setRunning(false);
    setRemaining(FOCUS_SECONDS);
  };

  const mm = String(Math.floor(remaining / 60)).padStart(2, "0");
  const ss = String(remaining % 60).padStart(2, "0");
  const started = running || remaining !== FOCUS_SECONDS;

  return (
    <div className="flex items-center" role="group" aria-label="مؤقّت التركيز">
      <button
        type="button"
        onClick={toggle}
        className={cn(
          "focus-ring inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-[14px] transition-colors",
          running ? "bg-brand/10 text-brand" : "text-slate-400 hover:bg-white/[0.06] hover:text-white",
        )}
        aria-label={running ? "إيقاف مؤقّت التركيز" : "ابدأ جلسة تركيز ٢٥ دقيقة"}
        title="جلسة تركيز ٢٥ دقيقة"
        data-testid="focus-timer"
      >
        {running ? <Pause className="h-4 w-4" /> : started ? <Play className="h-4 w-4" /> : <Timer className="h-4 w-4" />}
        <span className="font-mono tabular-nums" dir="ltr">
          {mm}:{ss}
        </span>
      </button>
      {started && !running ? (
        <button
          type="button"
          onClick={reset}
          className="focus-ring grid h-9 w-8 place-items-center rounded-md text-slate-500 hover:text-white"
          aria-label="أعد المؤقّت"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}
