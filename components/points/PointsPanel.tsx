"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Gift,
  GraduationCap,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { usePoints } from "./PointsProvider";
import {
  POINT_SERVICES,
  POINTS_POLICY,
  pointServiceLabel,
  type PointReward,
  type PointServiceId,
  type PointsRedemptionEntry,
} from "@/lib/points";
import { buttonStyles } from "@/lib/ui";
import { accessHeaders } from "@/lib/userKey";
import { cn } from "@/lib/utils";

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("ar-JO", { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return iso;
  }
}

function fmtDay(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("ar-JO", { dateStyle: "medium" });
  } catch {
    return iso ?? "";
  }
}

function rewardLabel(entry: PointsRedemptionEntry): string {
  if (entry.reward === "services2") return "خدمتان مجانًا · 7 أيام";
  if (entry.reward === "discount50") return "خصم 50% على الاشتراك";
  return `شهر مجاني كامل · ${POINTS_POLICY.freeMonthDays} يومًا`;
}

const TIERS: Array<{
  reward: PointReward;
  cost: number;
  badge: string;
  title: string;
  text: string;
  icon: typeof Gift;
}> = [
  {
    reward: "services2",
    cost: POINTS_POLICY.servicesCost,
    badge: "50 نقطة",
    title: "أي خدمتين من خدمات فَهِّمني",
    text: "اختر خدمتين واستخدمهما مجانًا 7 أيام — حتى لو انتهى اشتراكك، أو قبل ما تشترك.",
    icon: Sparkles,
  },
  {
    reward: "discount50",
    cost: POINTS_POLICY.discountCost,
    badge: "200 نقطة",
    title: `خصم ${POINTS_POLICY.discountPercent}% على الاشتراك الشهري`,
    text: "كود خصم يصير تستخدمه عند تجديد اشتراكك الشهري معنا. يبقى صالحًا 30 يومًا.",
    icon: GraduationCap,
  },
  {
    reward: "month_free",
    cost: POINTS_POLICY.freeMonthCost,
    badge: "500 نقطة",
    title: "شهر اشتراك كامل مجانًا",
    text: "نضيف لك 30 يومًا كاملة على اشتراكك الحالي، أو نفعّل مفتاحك من جديد إذا كان منتهيًا.",
    icon: Gift,
  },
];

export function PointsPanel() {
  const { isOpen, close, summary, loading, error, refresh } = usePoints();
  const [choosing, setChoosing] = useState(false);
  const [selected, setSelected] = useState<PointServiceId[]>([]);
  const [confirm, setConfirm] = useState<PointReward | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string; code?: string | null } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setChoosing(false);
    setSelected([]);
    setConfirm(null);
    setBusy(null);
    setNotice(null);
    setCopied(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [isOpen, close]);

  const copyText = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  }, []);

  const redeem = async (reward: PointReward) => {
    setBusy(reward);
    setNotice(null);
    try {
      const response = await fetch("/api/points/redeem", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json", ...accessHeaders() },
        body: JSON.stringify(reward === "services2" ? { reward, services: selected } : { reward }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        code?: string;
        balance?: number;
        keyExpiresAt?: string | null;
        redemption?: PointsRedemptionEntry;
      };
      if (!response.ok || !data.ok) {
        setNotice({ tone: "error", text: data.error ?? "تعذّر الاستبدال. أعد المحاولة." });
        return;
      }

      let text = "";
      if (reward === "services2") {
        text = `تم! خدمتاك المجانيتان لمدة ${POINTS_POLICY.servicesDays} أيام: ${selected
          .map(pointServiceLabel)
          .join(" + ")}. تبدأ الباقة فورًا إذا اشتراكك منتهٍ، أو بعد انتهاء اشتراكك الحالي.`;
      } else if (reward === "discount50") {
        text = "تم! كود الخصم جاهز. احفظه وابعته لنا على واتساب مع طلب التجديد قبل انتهاء صلاحيته.";
      } else {
        text = `تم! أضفنا ${POINTS_POLICY.freeMonthDays} يومًا إلى اشتراكك${
          data.keyExpiresAt ? ` — صار ساريًا حتى ${fmtDate(data.keyExpiresAt)}` : ""
        }.`;
      }
      setNotice({ tone: "success", text, code: reward === "discount50" ? data.redemption?.code ?? null : null });
      setChoosing(false);
      setSelected([]);
      setConfirm(null);
      await refresh();
      if (reward !== "discount50") {
        // نترك رسالة النجاح لحظة، ثم نعيد فحص الصلاحية (مطلوب بعد انتهاء الاشتراك أو تغيير الباقة).
        window.setTimeout(() => window.dispatchEvent(new Event("fahimni:access-changed")), 1400);
      }
    } catch {
      setNotice({ tone: "error", text: "تعذّر الاتصال بالخادم. تحقق من الإنترنت وأعد المحاولة." });
    } finally {
      setBusy(null);
    }
  };

  const toggleService = (id: PointServiceId) => {
    setSelected((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= POINTS_POLICY.servicesCount) return current;
      return [...current, id];
    });
  };

  if (!isOpen) return null;

  const balance = summary?.balance ?? 0;
  const earnedToday = summary?.earnedToday ?? 0;
  const now = Date.now();
  const activeDiscounts = (summary?.redemptions ?? []).filter(
    (entry) =>
      entry.reward === "discount50" &&
      entry.code &&
      (!entry.expiresAt || Date.parse(entry.expiresAt) > now),
  );
  const activePass = summary?.activePass ?? null;
  const passDays = activePass
    ? Math.max(1, Math.ceil((Date.parse(activePass.expiresAt) - now) / 86_400_000))
    : 0;

  return (
    <div
      className="no-print fixed inset-0 z-[120] flex items-end justify-center bg-[#0A0F1E]/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="points-dialog-title"
        className="sheet max-h-[93dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-white/15 p-5 text-white shadow-lift sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="points-dialog-title" className="font-display flex items-center gap-2 text-[1.55rem] font-bold leading-snug">
              <Star className="h-5 w-5 fill-gold-light text-gold-light" aria-hidden="true" />
              نقاط فَهِّمني
            </h2>
            <p className="mt-1 text-[13.5px] leading-7 text-slate-400">
              كل ما تدرسه بعمق يرجّعلك نقاطًا — والنقاط تتحول لخدمات وخصومات.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="إغلاق محفظة النقاط"
            className="focus-ring rounded-md p-1.5 text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {notice ? (
          <div
            role={notice.tone === "error" ? "alert" : "status"}
            className={cn(
              "mt-4 rounded-xl border px-4 py-3 text-[13.5px] leading-7",
              notice.tone === "success"
                ? "border-tick/35 bg-tick/[0.08] text-slate-100"
                : "border-pen/40 bg-pen/[0.08] text-pen-dark",
            )}
          >
            <p className="flex items-start gap-2">
              {notice.tone === "success" ? (
                <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-tick" />
              ) : null}
              {notice.text}
            </p>
            {notice.code ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code dir="ltr" className="rounded-lg border border-gold/30 bg-gold/[0.08] px-3 py-1.5 text-[15px] font-semibold tracking-wider text-gold-light">
                  {notice.code}
                </code>
                <button type="button" onClick={() => void copyText(notice.code ?? "")} className={buttonStyles("secondary", "sm")}>
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "تم النسخ" : "انسخ الكود"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}

        {!summary && loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-[14px] text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
            نحمّل نقاطك…
          </div>
        ) : !summary && error ? (
          <div className="py-10 text-center">
            <p role="alert" className="text-[14px] leading-7 text-pen-dark">{error}</p>
            <button type="button" onClick={() => void refresh()} className={buttonStyles("secondary", "sm", "mt-3")}>
              <RefreshCw className="h-3.5 w-3.5" />
              إعادة المحاولة
            </button>
          </div>
        ) : summary ? (
          <>
            {/* الرصيد */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/25 bg-gold/[0.06] p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-full border border-gold/40 bg-gold/15 text-gold-light">
                  <Star className="h-6 w-6 fill-current" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[12.5px] text-slate-400">رصيدك من نقاط فَهِّمني</p>
                  <p className="font-display text-[2.3rem] font-bold leading-none text-white">
                    {balance}
                    <span className="ms-2 text-[15px] font-normal text-slate-400">نقطة</span>
                  </p>
                </div>
              </div>
              <div className="text-start text-[12.5px] leading-6 text-slate-400 sm:text-end">
                <p>
                  اليوم: <span className="font-medium text-slate-200">{earnedToday} / {summary.dailyCap}</span> نقطة
                </p>
                <p>
                  مجموع ما ربحته: <span className="font-medium text-slate-200">{summary.lifetimeEarned}</span> نقطة
                </p>
              </div>
            </div>

            {activePass ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand/25 bg-brand/[0.06] px-3.5 py-2.5 text-[13px] leading-7 text-slate-300">
                <Sparkles className="h-4 w-4 shrink-0 text-brand-soft" />
                <span>
                  باقتك المجانية: <strong className="text-white">{activePass.services.map(pointServiceLabel).join(" + ")}</strong>
                  {" "}· صالحة حتى {fmtDay(activePass.expiresAt)} (متبقي {passDays} يوم)
                </span>
              </div>
            ) : null}

            {/* خيارات الاستبدال */}
            <h3 className="font-display mt-6 text-[1.25rem] font-bold text-white">خيارات الاستبدال</h3>
            <div className="mt-3 grid gap-3">
              {TIERS.map((tier) => {
                const Icon = tier.icon;
                const affordable = balance >= tier.cost;
                const remaining = Math.max(0, tier.cost - balance);
                const percent = Math.min(100, Math.round((balance / tier.cost) * 100));
                const isBusy = busy === tier.reward;
                return (
                  <div key={tier.reward} className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-gold-light">
                          <Icon className="h-4.5 w-4.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[12px] font-medium text-gold-light">{tier.badge}</p>
                          <h4 className="text-[15px] font-semibold text-white">{tier.title}</h4>
                          <p className="mt-1 text-[13px] leading-6 text-slate-400">{tier.text}</p>
                        </div>
                      </div>
                      <div className="w-full sm:w-auto">
                        {!affordable ? (
                          <p className="text-[12.5px] text-slate-500">باقي {remaining} نقطة</p>
                        ) : confirm === tier.reward ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void redeem(tier.reward)}
                              disabled={Boolean(busy)}
                              className={buttonStyles("primary", "sm")}
                            >
                              {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                              تأكيد الاستبدال
                            </button>
                            <button type="button" onClick={() => setConfirm(null)} disabled={Boolean(busy)} className={buttonStyles("ghost", "sm")}>
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(busy)}
                            onClick={() => {
                              setNotice(null);
                              setConfirm(null);
                              if (tier.reward === "services2") {
                                setChoosing(true);
                                setSelected([]);
                                window.setTimeout(() => document.getElementById("points-choose-services")?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 60);
                              } else {
                                setConfirm(tier.reward);
                              }
                            }}
                            className={buttonStyles("secondary", "sm")}
                          >
                            استبدل الآن
                          </button>
                        )}
                      </div>
                    </div>
                    {!affordable ? (
                      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                        <span className="block h-full rounded-full bg-gold-light/70" style={{ width: `${percent}%` }} />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* اختيار خدمتين */}
            {choosing ? (
              <div id="points-choose-services" className="mt-3 rounded-xl border border-brand/30 bg-brand/[0.05] p-4">
                <h4 className="text-[15px] font-semibold text-white">اختر خدمتين مجانيتين</h4>
                <p className="mt-1 text-[13px] leading-6 text-slate-400">
                  اخترت {selected.length} من {POINTS_POLICY.servicesCount} — الباقة مدتها {POINTS_POLICY.servicesDays} أيام.
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {POINT_SERVICES.map((service) => {
                    const active = selected.includes(service.id);
                    const full = !active && selected.length >= POINTS_POLICY.servicesCount;
                    return (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => toggleService(service.id)}
                        disabled={full || Boolean(busy)}
                        aria-pressed={active}
                        className={cn(
                          "focus-ring rounded-lg border p-3 text-start transition-colors disabled:opacity-40",
                          active ? "border-brand bg-brand/15" : "border-white/12 bg-white/[0.025] hover:border-white/30",
                        )}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-[14px] font-medium text-white">{service.label}</span>
                          {active ? <Check className="h-4 w-4 shrink-0 text-brand-soft" /> : null}
                        </span>
                        <span className="mt-1 block text-[12px] leading-6 text-slate-400">{service.description}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void redeem("services2")}
                    disabled={selected.length !== POINTS_POLICY.servicesCount || Boolean(busy)}
                    className={buttonStyles("primary", "sm")}
                  >
                    {busy === "services2" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    استبدل {POINTS_POLICY.servicesCost} نقطة بهاتين الخدمتين
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChoosing(false);
                      setSelected([]);
                    }}
                    disabled={Boolean(busy)}
                    className={buttonStyles("ghost", "sm")}
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            ) : null}

            {/* أكواد الخصم الفعالة */}
            {activeDiscounts.length > 0 ? (
              <>
                <h3 className="font-display mt-6 text-[1.25rem] font-bold text-white">أكواد الخصم عندك</h3>
                <div className="mt-2 grid gap-2">
                  {activeDiscounts.map((entry) => (
                    <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gold/25 bg-gold/[0.05] px-3.5 py-2.5">
                      <div>
                        <code dir="ltr" className="text-[15px] font-semibold tracking-wider text-gold-light">{entry.code}</code>
                        <p className="mt-0.5 text-[12px] text-slate-400">
                          خصم {POINTS_POLICY.discountPercent}% · صالح حتى {fmtDay(entry.expiresAt)}
                        </p>
                      </div>
                      <button type="button" onClick={() => void copyText(entry.code ?? "")} className={buttonStyles("secondary", "sm")} aria-label="نسخ كود الخصم">
                        <Copy className="h-3.5 w-3.5" />
                        نسخ
                      </button>
                    </div>
                  ))}
                </div>
              </>
            ) : null}

            {/* كيف تجمع النقاط */}
            <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.025] p-4">
              <h3 className="flex items-center gap-2 text-[15px] font-semibold text-white">
                <Clock className="h-4 w-4 text-brand-soft" />
                كيف تجمع النقاط؟
              </h3>
              <ol className="mt-2 grid list-inside list-decimal gap-1.5 text-[13px] leading-7 text-slate-300">
                <li>ارفع ملف المحاضرة من الصفحة الرئيسية.</li>
                <li>ادرسها <strong className="text-white">{POINTS_POLICY.minStudySeconds / 60} دقيقة فعلية</strong> (التبويب مفتوح وقدّامك) — وقت الغياب ما بينحسب.</li>
                <li>اعمل اختبارًا من <strong className="text-white">{POINTS_POLICY.minExamQuestions} أسئلة على الأقل</strong> ونجّح بنسبة <strong className="text-white">{POINTS_POLICY.quizPassPercent}%</strong> أو أكثر.</li>
                <li>اضغط زر <strong className="text-white">«استلم {POINTS_POLICY.perFile} نقاط»</strong> اللي يظهر داخل صفحة المحاضرة.</li>
              </ol>
              <p className="mt-2 text-[12.5px] leading-6 text-slate-500">
                جمع النقاط اختياري بالكامل. كل ملف يربح <strong className="text-slate-300">{POINTS_POLICY.perFile} نقاط مرة واحدة فقط</strong>،
                حتى لو رجعت درسته أو غيّرت اسمه. الحد اليومي <strong className="text-slate-300">{POINTS_POLICY.dailyCap} نقاط</strong>.
              </p>
            </div>

            {/* الملفات المحمية */}
            <h3 className="font-display mt-6 flex items-center gap-2 text-[1.25rem] font-bold text-white">
              <Lock className="h-4 w-4 text-slate-400" />
              ملفات أخذت نقاطها
            </h3>
            <p className="mt-1 text-[13px] leading-6 text-slate-400">
              هالملفات رح تبقى متاحة للدراسة والمراجعة كالعادة، بس ما رح تعطيك نقاطًا مرة ثانية.
            </p>
            {summary.files.length === 0 ? (
              <p className="mt-3 rounded-lg border border-dashed border-white/15 px-3.5 py-3 text-[13px] text-slate-500">
                ما في ملفات محسوبة بعد — أول ملف تكمل شروطه رح يظهر هنا.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.02]">
                {summary.files.map((file) => (
                  <li key={file.fileHash} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                    <span className="flex min-w-0 items-center gap-2 text-[13.5px] text-slate-200">
                      <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                      <span className="truncate" dir="auto">{file.fileName}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-[12.5px]">
                      <span className="text-gold-light">+{file.points}</span>
                      <span className="text-slate-500">{fmtDay(file.earnedAt)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {/* آخر الاستبدالات */}
            {summary.redemptions.length > 0 ? (
              <>
                <h3 className="font-display mt-6 text-[1.25rem] font-bold text-white">آخر الاستبدالات</h3>
                <ul className="mt-2 divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.02]">
                  {summary.redemptions.slice(0, 6).map((entry) => (
                    <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-[13px]">
                      <span className="text-slate-300">{rewardLabel(entry)}</span>
                      <span className="text-slate-500">−{entry.cost} نقطة · {fmtDay(entry.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </>
        ) : null}
      </section>
    </div>
  );
}
