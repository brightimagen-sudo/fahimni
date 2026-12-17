"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Loader2, LogOut, RefreshCw } from "lucide-react";
import { WelcomePage } from "@/components/welcome/WelcomePage";
import { EntitlementProvider, FULL_ENTITLEMENT, type EntitlementState } from "./EntitlementContext";
import { ExpiredAccountPage } from "@/components/points/ExpiredAccountPage";
import { PointsPanel } from "@/components/points/PointsPanel";
import { PointsProvider } from "@/components/points/PointsProvider";
import { FriendsPanel } from "@/components/friends/FriendsPanel";
import { FriendsProvider } from "@/components/friends/FriendsProvider";
import { normalizePointServices, pointServiceLabel, type PointServiceId } from "@/lib/points";
import { buttonStyles } from "@/lib/ui";
import { accessHeaders, clearAccessCode, getDeviceId, loadAccessCode, saveAccessCode } from "@/lib/userKey";

type Phase = "checking" | "locked" | "granted" | "offline" | "expired";

export interface GoogleUser {
  id: string;
  email: string;
  name: string;
  picture: string | null;
}

interface VerifyResult {
  ok: boolean;
  daysLeft?: number;
  error?: string;
  code?: string;
  mode?: "full" | "services";
  services?: PointServiceId[];
}

async function verify(code: string): Promise<VerifyResult> {
  const response = await fetch("/api/access", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...accessHeaders(code) },
    body: "{}",
  });
  let data: {
    ok?: boolean;
    daysLeft?: number;
    error?: string;
    code?: string;
    mode?: "full" | "services";
    services?: unknown;
  } = {};
  try {
    data = await response.json();
  } catch {
    /* ignore */
  }
  if (response.ok && data.ok) {
    return {
      ok: true,
      daysLeft: data.daysLeft,
      mode: data.mode === "services" ? "services" : "full",
      services: normalizePointServices(data.services),
    };
  }
  if (response.status >= 500) throw new Error("server");
  return { ok: false, error: data.error ?? "تعذّر التحقق من المفتاح.", code: data.code };
}

export function AccessGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("checking");
  const [daysLeft, setDaysLeft] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [trialBusy, setTrialBusy] = useState(false);
  const [trialMessage, setTrialMessage] = useState<string | null>(null);
  const [entitlement, setEntitlement] = useState<EntitlementState>(FULL_ENTITLEMENT);
  const [googleUser, setGoogleUser] = useState<GoogleUser | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleMessage, setGoogleMessage] = useState<string | null>(null);

  const check = useCallback(async (options?: { silent?: boolean }) => {
    const saved = loadAccessCode();
    if (!saved) {
      if (!options?.silent) setPhase("locked");
      return;
    }
    if (!options?.silent) setPhase("checking");
    try {
      const result = await verify(saved);
      if (result.ok) {
        setDaysLeft(result.daysLeft ?? null);
        setEntitlement({ mode: result.mode ?? "full", services: result.services ?? [] });
        setMessage(null);
        setPhase("granted");
      } else if (result.code === "ACCESS_EXPIRED") {
        // المفتاح صالح لكن الاشتراك منتهٍ — نعرض صفحة النقاط والتجديد بدل ما نضيّعه.
        setDraft(saved);
        setMessage(null);
        setPhase("expired");
      } else {
        // المفتاح المنتهي/غير الصحيح لا يمسح إلا غير الصالح؛ غيره يبقى للمحاولة مجددًا
        if (options?.silent) return;
        if (result.code === "ACCESS_INVALID") clearAccessCode();
        setDraft(result.code === "ACCESS_INVALID" ? "" : saved);
        setMessage(result.error ?? null);
        setPhase("locked");
      }
    } catch {
      if (!options?.silent) setPhase("offline");
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  // هل في جلسة جوجل محفوظة على هذا الجهاز؟
  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => (response.ok ? await response.json() : null))
      .then((data) => {
        if (!cancelled && data?.ok && data.user) setGoogleUser(data.user as GoogleUser);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // بعد استبدال النقاط (شهر مجاني/باقة خدمات) نعيد فحص الصلاحية بهدوء دون شاشة تحميل.
  useEffect(() => {
    const onAccessChanged = () => void check({ silent: true });
    window.addEventListener("fahimni:access-changed", onAccessChanged);
    return () => window.removeEventListener("fahimni:access-changed", onAccessChanged);
  }, [check]);

  // كم استخدم الطالب اليوم من حده اليومي (يتحدّث كل دقيقة وعند العودة للصفحة)
  const [usage, setUsage] = useState<{ limit: number | null; used: number } | null>(null);
  useEffect(() => {
    if (phase !== "granted" || entitlement.mode !== "full") {
      setUsage(null);
      return;
    }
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
  }, [phase, entitlement.mode]);

  /** يربط المفتاح بحساب جوجل الحالي والجهاز، ثم يحفظه. */
  const linkKeyAndVerify = async (rawCode: string): Promise<boolean> => {
    const code = rawCode.replace(/\s+/g, "").toUpperCase();
    try {
      const response = await fetch("/api/auth/link-key", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "x-device-id": getDeviceId() },
        body: JSON.stringify({ accessKey: code, deviceId: getDeviceId() }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        user?: GoogleUser;
      };
      if (!response.ok || !data.ok) {
        setMessage(data.error ?? "تعذّر ربط المفتاح. أعد المحاولة.");
        return false;
      }
      if (data.user) setGoogleUser(data.user);
      saveAccessCode(code);
      setDraft(code);
      setMessage(null);
      return true;
    } catch {
      setMessage("تعذّر الاتصال بالخادم. تحقق من الإنترنت وأعد المحاولة.");
      return false;
    }
  };

  const submit = async () => {
    const code = draft.replace(/\s+/g, "").toUpperCase();
    if (code.length < 6) {
      setMessage("اكتب مفتاح الاشتراك كاملًا.");
      return;
    }
    if (!googleUser) {
      setMessage("سجّل دخولك بحساب جوجل أولًا من الزر بالأعلى، وبعدها اضغط دخول.");
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const linked = await linkKeyAndVerify(code);
      if (linked) await check();
    } finally {
      setBusy(false);
    }
  };

  /** بعد اختيار حساب جوجل: ننشئ الجلسة، وإذا عند الطالب مفتاح محفوظ/مكتوب نربطه فورًا. */
  const handleGoogleCredential = async (credential: string) => {
    setGoogleBusy(true);
    setGoogleMessage(null);
    try {
      const response = await fetch("/api/auth/google", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        user?: GoogleUser;
        error?: string;
      };
      if (!response.ok || !data.ok || !data.user) {
        setGoogleMessage(data.error ?? "تعذّر تسجيل الدخول بجوجل. أعد المحاولة.");
        return;
      }
      setGoogleUser(data.user);
      setMessage(null);
      const candidate = (draft || loadAccessCode()).trim();
      if (candidate.replace(/\s+/g, "").length >= 6) {
        const linked = await linkKeyAndVerify(candidate);
        if (linked) await check();
      } else if (loadAccessCode()) {
        await check();
      }
    } catch {
      setGoogleMessage("تعذّر الاتصال بالخادم. تحقق من الإنترنت وأعد المحاولة.");
    } finally {
      setGoogleBusy(false);
    }
  };

  /** يبدأ تجربة مجانية محدودة: الخادم ينشئ مفتاحًا مؤقتًا (24 ساعة + حد طلبات) ونحفظه هنا. */
  const startTrial = async () => {
    if (!googleUser) {
      setTrialMessage("سجّل دخولك بحساب جوجل أولًا من الزر بالأعلى، وبعدها ابدأ التجربة المجانية.");
      return;
    }
    setTrialBusy(true);
    setTrialMessage(null);
    try {
      const response = await fetch("/api/trial/start", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "x-device-id": getDeviceId() },
        body: "{}",
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        expiresAt?: string;
        daysLeft?: number;
        error?: string;
      };
      if (response.status === 401 && data.code === "GOOGLE_REQUIRED") setGoogleUser(null);
      if (response.ok && data.ok && typeof data.code === "string") {
        saveAccessCode(data.code);
        setDraft(data.code);
        setDaysLeft(typeof data.daysLeft === "number" ? data.daysLeft : 1);
        setMessage(null);
        setEntitlement(FULL_ENTITLEMENT);
        setPhase("granted");
        window.scrollTo(0, 0);
      } else {
        setTrialMessage(data.error ?? "تعذّر بدء التجربة المجانية الآن. أعد المحاولة.");
      }
    } catch {
      setTrialMessage("تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة.");
    } finally {
      setTrialBusy(false);
    }
  };

  const logout = () => {
    clearAccessCode();
    setDraft("");
    setMessage(null);
    setTrialMessage(null);
    setGoogleMessage(null);
    setGoogleUser(null);
    setEntitlement(FULL_ENTITLEMENT);
    setPhase("locked");
    void fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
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
      <PointsProvider>
        <FriendsProvider>
        <EntitlementProvider value={entitlement}>
          {children}
          <PointsPanel />
          <FriendsPanel />
          <div
            className={`no-print fixed bottom-20 left-3 z-50 flex max-w-[calc(100vw-1.5rem)] flex-wrap items-center gap-x-2 gap-y-1 rounded-full md:bottom-3 border bg-sheet/95 px-3 py-1.5 text-[13px] shadow-md backdrop-blur ${
              low ? "border-pen text-pen-dark" : "border-white/15 text-slate-400"
            }`}
          >
            {entitlement.mode === "services" ? (
              <span title="باقة الخدمتين المجانية من استبدال النقاط">
                باقة الخدمتين: {entitlement.services.map(pointServiceLabel).join(" + ")}
                {" "}· {daysLeft !== null && daysLeft <= 0 ? "تنتهي اليوم" : `متبقي ${daysLeft ?? "—"} يوم`}
              </span>
            ) : null}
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
            {entitlement.mode === "full" && daysLeft !== null ? (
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
        </EntitlementProvider>
        </FriendsProvider>
      </PointsProvider>
    );
  }

  if (phase === "expired") {
    return (
      <PointsProvider>
        <ExpiredAccountPage onLogout={logout} />
        <PointsPanel />
      </PointsProvider>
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

  // أول زيارة (أو مفتاح منتهٍ/غير صالح): الواجهة التعريفية العامة قبل أي خدمات.
  return (
    <WelcomePage
      draft={draft}
      onDraftChange={(value) => {
        setDraft(value);
        if (message) setMessage(null);
      }}
      onLogin={() => void submit()}
      loginBusy={busy}
      loginMessage={message}
      onStartTrial={() => void startTrial()}
      trialBusy={trialBusy}
      trialMessage={trialMessage}
      googleUser={googleUser}
      onGoogleCredential={(credential) => void handleGoogleCredential(credential)}
      googleBusy={googleBusy}
      googleMessage={googleMessage}
      onGoogleLogout={logout}
    />
  );
}
