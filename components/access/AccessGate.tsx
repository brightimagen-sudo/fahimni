"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { KeyRound, Loader2, LogOut, MessageCircle, RefreshCw } from "lucide-react";
import { Brand } from "@/components/ui/Brand";
import { SITE_CONFIG } from "@/lib/siteConfig";
import { buttonStyles, inputStyles } from "@/lib/ui";
import { accessHeaders, clearAccessCode, loadAccessCode, saveAccessCode } from "@/lib/userKey";

type Phase = "checking" | "locked" | "granted" | "offline";

interface VerifyResult {
  ok: boolean;
  daysLeft?: number;
  error?: string;
  code?: string;
}

async function verify(code: string): Promise<VerifyResult> {
  const response = await fetch("/api/access", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...accessHeaders(code) },
    body: "{}",
  });
  let data: { ok?: boolean; daysLeft?: number; error?: string; code?: string } = {};
  try {
    data = await response.json();
  } catch {
    /* ignore */
  }
  if (response.ok && data.ok) return { ok: true, daysLeft: data.daysLeft };
  if (response.status >= 500) throw new Error("server");
  return { ok: false, error: data.error ?? "تعذّر التحقق من المفتاح.", code: data.code };
}

export function AccessGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("checking");
  const [daysLeft, setDaysLeft] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = useCallback(async () => {
    const saved = loadAccessCode();
    if (!saved) {
      setPhase("locked");
      return;
    }
    setPhase("checking");
    try {
      const result = await verify(saved);
      if (result.ok) {
        setDaysLeft(result.daysLeft ?? null);
        setPhase("granted");
      } else {
        // المفتاح المنتهي نُبقيه محفوظًا ليعمل مباشرة بعد التجديد؛ غير الصحيح نمسحه
        if (result.code === "ACCESS_INVALID") clearAccessCode();
        setDraft(result.code === "ACCESS_INVALID" ? "" : saved);
        setMessage(result.error ?? null);
        setPhase("locked");
      }
    } catch {
      setPhase("offline");
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  // كم استخدم الطالب اليوم من حده اليومي (يتحدّث كل دقيقة وعند العودة للصفحة)
  const [usage, setUsage] = useState<{ limit: number | null; used: number } | null>(null);
  useEffect(() => {
    if (phase !== "granted") return;
    let stopped = false;
    const load = async () => {
      try {
        const response = await fetch("/api/usage", { cache: "no-store", headers: accessHeaders() });
        if (!response.ok) return;
        const data = (await response.json()) as { limit: number | null; used: number };
        if (!stopped) setUsage(data);
      } catch {
        /* العدّاد اختياري */
      }
    };
    void load();
    const timer = window.setInterval(load, 60_000);
    window.addEventListener("focus", load);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [phase]);

  const submit = async () => {
    const code = draft.replace(/\s+/g, "").toUpperCase();
    if (code.length < 6) {
      setMessage("اكتب مفتاح الاشتراك كاملًا.");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const result = await verify(code);
      if (result.ok) {
        saveAccessCode(code);
        setDaysLeft(result.daysLeft ?? null);
        setPhase("granted");
      } else {
        setMessage(result.error ?? "المفتاح غير صحيح.");
      }
    } catch {
      setMessage("تعذّر الاتصال بالخادم. تحقق من الإنترنت وأعد المحاولة.");
    } finally {
      setBusy(false);
    }
  };

  const logout = () => {
    clearAccessCode();
    setDraft("");
    setMessage(null);
    setPhase("locked");
  };

  if (phase === "granted") {
    const low = daysLeft !== null && daysLeft <= 3;
    const usageLimit = usage?.limit ?? null;
    const unlimited = usageLimit != null && usageLimit >= 1_000_000;
    const usedPercent =
      usage && usageLimit != null && !unlimited && usageLimit > 0
        ? Math.min(100, Math.round((usage.used / usageLimit) * 100))
        : null;
    const usageLow =
      usageLimit != null && !unlimited && usageLimit - (usage?.used ?? 0) <= usageLimit * 0.1;
    return (
      <>
        {children}
        <div
          className={`no-print fixed bottom-20 left-3 z-50 flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center gap-x-2 gap-y-1 rounded-full md:bottom-3 border bg-sheet/95 px-3 py-1.5 text-[13px] shadow-md backdrop-blur ${
            low ? "border-pen text-pen-dark" : "border-white/15 text-slate-400"
          }`}
        >
          {usage?.limit != null ? (
            <span
              className={`inline-flex items-center gap-1.5 ${usageLow ? "font-medium text-pen-dark" : undefined}`}
              title="طلبات الذكاء الاصطناعي اليوم. طلبات مفتاحك الشخصي لا تُحسب."
            >
              <span>
                اليوم: {usage.used} / {unlimited ? "بلا حد" : usage.limit}
                {usedPercent !== null ? ` · ${usedPercent}%` : ""}
              </span>
              {usedPercent !== null ? (
                <span className="h-1.5 w-12 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                  <span
                    className={`block h-full rounded-full ${usageLow ? "bg-pen" : "bg-brand"}`}
                    style={{ width: `${usedPercent}%` }}
                  />
                </span>
              ) : null}
            </span>
          ) : null}
          {daysLeft !== null ? (
            <span>{daysLeft <= 0 ? "ينتهي اشتراكك اليوم" : `متبقي ${daysLeft} يوم من اشتراكك`}</span>
          ) : null}
          <button
            type="button"
            onClick={logout}
            className="focus-ring inline-flex items-center gap-1 rounded-full px-1.5 text-slate-500 hover:text-white"
            aria-label="تسجيل الخروج"
          >
            <LogOut className="h-3.5 w-3.5" />
            خروج
          </button>
        </div>
      </>
    );
  }

  if (phase === "checking") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper">
        <Loader2 className="h-6 w-6 animate-spin text-slate-500" aria-label="جارٍ التحقق" />
      </main>
    );
  }

  if (phase === "offline") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-paper px-4">
        <div className="w-full max-w-md rounded-xl border border-white/10 bg-sheet p-6 text-center shadow-sm">
          <p className="text-[15px] text-slate-200">تعذّر الاتصال بالخادم للتحقق من اشتراكك.</p>
          <button type="button" onClick={() => void check()} className={buttonStyles("primary", "md", "mt-4")}>
            <RefreshCw className="h-4 w-4" />
            إعادة المحاولة
          </button>
        </div>
      </main>
    );
  }

  const waLink = `https://wa.me/${SITE_CONFIG.whatsappNumber}?text=${encodeURIComponent(
    "مرحبًا، أريد الاشتراك في موقع فَهِّمني",
  )}`;

  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <Brand size="lg" />
          <p className="mt-3 text-[14.5px] leading-7 text-slate-400">
            مكتبة مواد جامعية مع مساعد ذكاء اصطناعي يشرح ويترجم ويختبرك.
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-sheet p-6 shadow-sm">
          <label htmlFor="access-code" className="mb-2 flex items-center gap-2 text-[14px] font-medium text-white">
            <KeyRound className="h-4 w-4 text-brand" />
            مفتاح الاشتراك
          </label>
          <input
            id="access-code"
            dir="ltr"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void submit();
            }}
            placeholder="FHM-XXXX-XXXX-XXXX"
            className={`${inputStyles} text-center tracking-wider`}
          />
          {message ? (
            <p role="alert" className="mt-3 text-[13.5px] leading-6 text-pen-dark">
              {message}
            </p>
          ) : null}
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy}
            className={buttonStyles("primary", "lg", "mt-4 w-full")}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            دخول
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-white/10 bg-sheet/70 p-5 text-center">
          <p className="text-[14px] font-medium text-white">ما عندك مفتاح؟</p>
          <p className="mt-2 text-sm font-semibold text-pen-dark">عرض لفترة محدودة</p>
          <p className="mt-1 text-white">
            <s className="text-slate-400 decoration-pen decoration-2"><span className="sr-only">بدل </span>{SITE_CONFIG.oldPriceText}</s>{" "}
            <strong className="hl text-2xl">{SITE_CONFIG.priceText}</strong>
          </p>
          <p className="mt-2 text-[13.5px] leading-6 text-slate-400">{SITE_CONFIG.paymentHint}</p>
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonStyles("gold", "md", "mt-3")}
          >
            <MessageCircle className="h-4 w-4" />
            تواصل عبر واتساب
          </a>
        </div>
      </div>
    </main>
  );
}
