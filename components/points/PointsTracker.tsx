"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Loader2, Lock, Star } from "lucide-react";
import { usePoints } from "./PointsProvider";
import { POINTS_POLICY } from "@/lib/points";
import type { StudySession } from "@/lib/types";
import { buttonStyles } from "@/lib/ui";
import { accessHeaders } from "@/lib/userKey";
import { cn } from "@/lib/utils";

interface ExamResult {
  correct: number;
  total: number;
}

interface PointsTrackerProps {
  session: StudySession;
  /** أفضل نتيجة اختبار لهذه المحاضرة (تُحدَّث من ExamView). */
  examResult: ExamResult | null;
  onNotify?: (message: string, tone?: "success" | "error") => void;
}

type TrackerPhase = "starting" | "tracking" | "ineligible" | "error";

const CLAIM_ERRORS: Record<string, string> = {
  ALREADY_EARNED: "هذا الملف محسوب لك من قبل — ما بيعطي نقاطًا مرة ثانية.",
  DAILY_CAP: `وصلت الحد اليومي (${POINTS_POLICY.dailyCap} نقاط). ارجع بكرا وكمّل — نقاطك محفوظة.`,
  NOT_ENOUGH_STUDY: `وقت الدراسة الفعّال أقل من ${POINTS_POLICY.minStudySeconds / 60} دقيقة. كمّل شوية وارجع استلم نقاطك.`,
  EXAM_FAILED: `النتيجة أقل من ${POINTS_POLICY.quizPassPercent}%. أعد الاختبار ولما تنجح اضغط استلام النقاط.`,
  EXAM_INVALID: `الاختبار لازم يكون ${POINTS_POLICY.minExamQuestions} أسئلة على الأقل.`,
  NOT_TRACKED: "ما لقينا جلسة متابعة لهذا الملف. أعد فتح المحاضرة وجرّب من جديد.",
  KEY_INACTIVE: "مفتاحك موقوف حاليًا.",
};

/**
 * متابعة «نقاط فَهِّمني» للمحاضرة الحالية: وقت الدراسة الفعّال يُحسب على الخادم بنبضات
 * أثناء ظهور التبويب. المطالبة بالنقاط اختيارية وتظهر فقط بعد 15 دقيقة + اختبار ناجح.
 */
export function PointsTracker({ session, examResult, onNotify }: PointsTrackerProps) {
  const fileHash = session.fileHash;
  const textHash = session.textHash;
  const { refresh } = usePoints();

  const [phase, setPhase] = useState<TrackerPhase>("starting");
  const [reason, setReason] = useState<string | null>(null);
  const [activeSeconds, setActiveSeconds] = useState(0);
  const [earnedToday, setEarnedToday] = useState(0);
  const [earned, setEarned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [claimMessage, setClaimMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  const required = POINTS_POLICY.minStudySeconds;
  const examPassed = useMemo(() => {
    if (!examResult || examResult.total < POINTS_POLICY.minExamQuestions) return false;
    return examResult.correct * 100 >= POINTS_POLICY.quizPassPercent * examResult.total;
  }, [examResult]);

  // 1) بدء/استئناف جلسة متابعة الملف
  useEffect(() => {
    if (!fileHash || !textHash) return;
    let cancelled = false;
    setPhase("starting");
    setReason(null);
    setEarned(false);
    setEarnedToday(0);
    setClaimMessage(null);
    setStartError(null);
    setActiveSeconds(0);

    const start = async () => {
      try {
        const response = await fetch("/api/points/study", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json", ...accessHeaders() },
          body: JSON.stringify({
            action: "start",
            fileHash,
            textHash,
            fileName: session.fileName.slice(0, 200),
            pageCount: session.pageCount,
          }),
        });
        const data = (await response.json().catch(() => ({}))) as {
          ok?: boolean;
          eligible?: boolean;
          reason?: string;
          activeSeconds?: number;
          earnedToday?: number;
          error?: string;
        };
        if (cancelled) return;
        if (!response.ok || !data.ok) {
          setStartError(data.error ?? "تعذّر بدء متابعة النقاط الآن.");
          setPhase("error");
          return;
        }
        if (data.eligible === false) {
          setReason(data.reason ?? null);
          setEarnedToday(Number(data.earnedToday) || 0);
          setEarned(data.reason === "already_earned");
          setPhase("ineligible");
          return;
        }
        setActiveSeconds(Number(data.activeSeconds) || 0);
        setEarnedToday(Number(data.earnedToday) || 0);
        setPhase("tracking");
      } catch {
        if (!cancelled) {
          setStartError("تعذّر الاتصال بالخادم لمتابعة النقاط.");
          setPhase("error");
        }
      }
    };

    void start();
    return () => {
      cancelled = true;
    };
  }, [fileHash, textHash, session.fileName, session.pageCount]);

  // 2) نبضات الوقت: تُرسل كل 20 ثانية والمتصفح ظاهر فقط.
  useEffect(() => {
    if (phase !== "tracking" || earned || !fileHash) return;
    let stopped = false;
    const beat = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/points/study", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json", ...accessHeaders() },
          body: JSON.stringify({ action: "heartbeat", fileHash }),
        });
        const data = (await response.json().catch(() => ({}))) as { ok?: boolean; activeSeconds?: number };
        if (!stopped && response.ok && data.ok && typeof data.activeSeconds === "number") {
          setActiveSeconds(data.activeSeconds);
        }
      } catch {
        /* النبضة القادمة تحاول مجددًا */
      }
    };
    const timer = window.setInterval(() => void beat(), POINTS_POLICY.heartbeatSeconds * 1000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void beat();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [phase, earned, fileHash]);

  // 3) المطالبة الاختيارية بالنقاط
  const claim = useCallback(async () => {
    if (!fileHash || !examResult || busy || earned) return;
    setBusy(true);
    setClaimMessage(null);
    try {
      const response = await fetch("/api/points/study", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json", ...accessHeaders() },
        body: JSON.stringify({
          action: "claim",
          fileHash,
          quizCorrect: examResult.correct,
          quizTotal: examResult.total,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        error?: string;
        balance?: number;
        earnedToday?: number;
        activeSeconds?: number;
      };
      if (response.ok && data.ok) {
        setEarned(true);
        setActiveSeconds(required);
        setEarnedToday(data.earnedToday ?? earnedToday + POINTS_POLICY.perFile);
        const message = `ممتاز! ربحت ${POINTS_POLICY.perFile} نقاط من هذا الملف — رصيدك صار ${data.balance ?? "—"} نقطة.`;
        setClaimMessage({ tone: "success", text: message });
        onNotify?.(`ربحت ${POINTS_POLICY.perFile} نقاط من «${session.fileName}»`, "success");
        await refresh();
        window.dispatchEvent(new Event("fahimni:points-changed"));
      } else {
        if (data.code === "ALREADY_EARNED") setEarned(true);
        if (typeof data.activeSeconds === "number") setActiveSeconds(data.activeSeconds);
        setClaimMessage({
          tone: "error",
          text: CLAIM_ERRORS[data.code ?? ""] ?? data.error ?? "تعذّر استلام النقاط. أعد المحاولة.",
        });
      }
    } catch {
      setClaimMessage({ tone: "error", text: "تعذّر الاتصال بالخادم. تحقق من الإنترنت وأعد المحاولة." });
    } finally {
      setBusy(false);
    }
  }, [busy, earned, earnedToday, examResult, fileHash, onNotify, refresh, required, session.fileName]);

  if (!fileHash || !textHash) return null;

  const percent = Math.min(100, Math.round((activeSeconds / required) * 100));
  const remainingSeconds = Math.max(0, required - activeSeconds);
  const timeDone = activeSeconds >= required;
  const canClaim = phase === "tracking" && !earned && timeDone && examPassed;

  return (
    <section
      aria-label="نقاط فَهِّمني لهذه المحاضرة"
      className="no-print mb-4 rounded-xl border border-gold/25 bg-gold/[0.045] p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[14.5px] font-semibold text-white">
          <Star className="h-4 w-4 fill-gold-light text-gold-light" aria-hidden="true" />
          نقاط فَهِّمني
          <span className="rounded-full border border-gold/30 bg-gold/10 px-2 py-0.5 text-[11.5px] font-medium text-gold-light">
            +{POINTS_PER_FILE_LABEL}
          </span>
        </h2>
        {phase === "tracking" || phase === "ineligible" ? (
          <span className="text-[12px] text-slate-500">اليوم: {earnedToday} / {POINTS_POLICY.dailyCap} نقطة</span>
        ) : null}
      </div>

      {phase === "starting" ? (
        <p className="mt-2 flex items-center gap-2 text-[13px] text-slate-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          نجهّز متابعة النقاط لهذا الملف…
        </p>
      ) : phase === "error" ? (
        <p className="mt-2 text-[13px] leading-7 text-slate-400">
          {startError} <span className="text-slate-500">(تقدر تكمل الدراسة عادي، والنقاط مرجعنا نحاول عليها لاحقًا.)</span>
        </p>
      ) : phase === "ineligible" && reason === "already_earned" ? (
        <p className="mt-2 flex items-start gap-2 text-[13px] leading-7 text-slate-300">
          <Lock className="mt-1 h-4 w-4 shrink-0 text-slate-500" />
          هذا الملف محسوب لك من قبل — تقدر تدرسه وتراجعه كيفما بدك، بس ما بيعطي نقاطًا مرة ثانية.
        </p>
      ) : phase === "ineligible" && reason === "daily_cap" ? (
        <p className="mt-2 flex items-start gap-2 text-[13px] leading-7 text-slate-300">
          <Clock className="mt-1 h-4 w-4 shrink-0 text-gold-light" />
          وصلت الحد اليومي ({POINTS_POLICY.dailyCap} نقاط). ارجع بكرا وكمّل — نقاطك محفوظة، والمحاضرة بتضل شغالة عادي.
        </p>
      ) : earned ? (
        <div className="mt-2">
          <p className="flex items-start gap-2 text-[13.5px] leading-7 text-slate-100">
            <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-tick" />
            {claimMessage?.text ?? `ربحت ${POINTS_POLICY.perFile} نقاط من هذا الملف. رح يضل محسوبًا كمستخدم ولا يعطي نقاطًا جديدة.`}
          </p>
        </div>
      ) : (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-2 text-[12.5px]">
                <span className="text-slate-400">وقت الدراسة الفعّال</span>
                <span className={timeDone ? "font-medium text-tick" : "text-slate-300"}>
                  {timeDone ? "مكتمل ✓" : `باقي ${Math.ceil(remainingSeconds / 60)} دقيقة`}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                <span
                  className={cn("block h-full rounded-full transition-[width] duration-500", timeDone ? "bg-tick" : "bg-gold-light")}
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11.5px] leading-5 text-slate-500">
                يُحسب الوقت وأنت على الصفحة والتبويب ظاهر. الغياب أو إخفاء التبويب ما بينحسب.
              </p>
            </div>
            <div>
              <p className="text-[12.5px] text-slate-400">الاختبار المطلوب</p>
              {!examResult ? (
                <p className="mt-1 text-[12.5px] leading-6 text-slate-300">
                  لسا ما عملت اختبار — افتح تبويب «الامتحان» وحلّ {POINTS_POLICY.minExamQuestions} أسئلة على الأقل.
                </p>
              ) : examPassed ? (
                <p className="mt-1 text-[12.5px] leading-6 font-medium text-tick">
                  ناجح ✓ — {examResult.correct} من {examResult.total} ({Math.round((examResult.correct / examResult.total) * 100)}%)
                </p>
              ) : (
                <p className="mt-1 text-[12.5px] leading-6 text-pen-dark">
                  {examResult.correct} من {examResult.total} — لازم {POINTS_POLICY.quizPassPercent}% على الأقل. أعد المحاولة.
                </p>
              )}
              <p className="mt-1 text-[11.5px] leading-5 text-slate-500">
                شرط النقاط: {POINTS_POLICY.minExamQuestions} أسئلة على الأقل + نجاح {POINTS_POLICY.quizPassPercent}%.
              </p>
            </div>
          </div>

          {claimMessage?.tone === "error" ? (
            <p role="alert" className="mt-3 text-[13px] leading-7 text-pen-dark">{claimMessage.text}</p>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            {canClaim ? (
              <>
                <button
                  type="button"
                  onClick={() => void claim()}
                  disabled={busy}
                  className={buttonStyles("gold", "sm")}
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Star className="h-3.5 w-3.5" />}
                  استلم {POINTS_POLICY.perFile} نقاط
                </button>
                <span className="text-[12px] text-slate-500">اختياري — اضغط لما تكون جاهز.</span>
              </>
            ) : (
              <span className="text-[12px] leading-6 text-slate-500">
                زر استلام {POINTS_POLICY.perFile} نقاط يظهر بعد ما تكمّل الشرطين مع بعض — وما في خصم تلقائي.
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}

const POINTS_PER_FILE_LABEL = `${POINTS_POLICY.perFile} نقاط`;
