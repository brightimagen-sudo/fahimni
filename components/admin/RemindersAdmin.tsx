"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, CalendarClock, Loader2, MessageCircle, RefreshCw, Send } from "lucide-react";
import { buttonStyles } from "@/lib/ui";

interface ReminderConfig {
  configured: boolean;
  expiryTemplate: boolean;
  welcomeTemplate: boolean;
  language: string;
  siteUrl: string;
  expiryTemplateName: string;
  welcomeTemplateName: string;
  missing: string[];
}

interface ExpiringRow {
  id: string;
  student_name: string;
  phone: string | null;
  expires_at: string;
  is_active?: boolean;
}

interface ReminderLogRow {
  id?: string;
  created_at: string;
  key_id?: string;
  kind: string;
  channel?: string;
  status?: string;
  access_keys?: { student_name?: string | null; phone?: string | null } | null;
}

interface RemindersData {
  config: ReminderConfig;
  cronConfigured: boolean;
  expiring: ExpiringRow[];
  expiringError: string | null;
  logs: ReminderLogRow[];
  logsError: string | null;
  now: string;
}

interface RunResult {
  ok: boolean;
  configured: boolean;
  error?: string;
  considered: number;
  sent: number;
  skipped: number;
  failed: number;
  failures: Array<{ name: string; message: string }>;
}

const KIND_LABEL: Record<string, string> = {
  expiry_3d: "تنبيه قبل 3 أيام",
  expiry_1d: "تنبيه آخر يوم",
  welcome: "رسالة ترحيب",
};

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("ar-JO", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Amman" });
  } catch {
    return iso;
  }
}

function runErrorMessage(code: string | undefined): string {
  if (code === "WHATSAPP_NOT_CONFIGURED") return "إعدادات واتساب غير مكتملة — أكمل متغيرات البيئة أولًا.";
  if (code === "REMINDER_LOG_MISSING")
    return "جدول reminder_log غير موجود. شغّل ملف supabase/migrations/20261217_improvements.sql في SQL Editor أولًا.";
  if (code === "DB_ERROR") return "تعذّر قراءة المفاتيح من Supabase.";
  return code ?? "تعذّر تشغيل التذكيرات.";
}

export function RemindersAdmin() {
  const [data, setData] = useState<RemindersData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<RunResult | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/reminders", { cache: "no-store" });
      const payload = (await response.json().catch(() => ({}))) as RemindersData & { error?: string };
      if (response.status === 401) {
        window.location.reload();
        return;
      }
      if (!response.ok) throw new Error(payload.error ?? "تعذّر قراءة حالة التذكيرات.");
      setData(payload);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذّرت القراءة.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runNow = async () => {
    setRunning(true);
    setError(null);
    setRunResult(null);
    try {
      const response = await fetch("/api/admin/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run" }),
      });
      const payload = (await response.json().catch(() => ({}))) as RunResult & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "فشل تشغيل التذكيرات.");
      setRunResult(payload);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "فشل التشغيل.");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="grid gap-4">
      <section className="rounded-xl border border-white/10 bg-sheet p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-[17px] font-semibold text-white">
              <BellRing className="h-4 w-4 text-brand" />
              التذكيرات التلقائية عبر واتساب
            </h2>
            <p className="mt-1 max-w-3xl text-[13.5px] leading-7 text-slate-500">
              رسالة ترحيب فور إنشاء المفتاح (إن وُجد رقم هاتف)، وتنبيه قبل انتهاء الاشتراك بـ 3 أيام ثم قبل يوم واحد.
              تُرسل عبر WhatsApp Cloud API الرسمي (Meta) وبقوالب معتمدة مسبقًا.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void load()} disabled={loading} className={buttonStyles("secondary", "sm")}>
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              تحديث
            </button>
            <button type="button" onClick={() => void runNow()} disabled={running} className={buttonStyles("primary", "sm")}>
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              شغّل التذكيرات المستحقة الآن
            </button>
          </div>
        </div>
      </section>

      {error ? (
        <p role="alert" className="rounded-lg border border-rose-400/30 bg-rose-500/[0.07] p-3 text-[13.5px] leading-7 text-pen-dark">
          {error}
        </p>
      ) : null}

      {runResult ? (
        <section
          role="status"
          className={`rounded-lg border p-3 text-[13.5px] leading-7 ${
            runResult.ok ? "border-brand/30 bg-brand/[0.05] text-slate-300" : "border-rose-400/30 bg-rose-500/[0.07] text-pen-dark"
          }`}
        >
          {runResult.ok ? (
            <>
              فُحصت {runResult.considered} مفاتيح تنتهي خلال 3 أيام: أُرسل <b>{runResult.sent}</b> · تُخطّي {runResult.skipped} · فشل{" "}
              {runResult.failed}.
              {runResult.failures.length ? (
                <ul className="mt-2 list-inside list-disc text-[12.5px]">
                  {runResult.failures.slice(0, 8).map((item, index) => (
                    <li key={index}>
                      {item.name}: {item.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : (
            runErrorMessage(runResult.error)
          )}
        </section>
      ) : null}

      {data ? (
        <>
          <section className="grid gap-2.5 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-sheet p-3.5">
              <p className="flex items-center gap-1.5 text-[12.5px] text-slate-400">
                <MessageCircle className="h-3.5 w-3.5" />
                WhatsApp Cloud API
              </p>
              <p className={`mt-1 text-[18px] font-semibold ${data.config.configured ? "text-tick" : "text-pen-dark"}`}>
                {data.config.configured ? "مضبوط" : "غير مضبوط"}
              </p>
              <p className="mt-1 text-[12.5px] leading-6 text-slate-500">
                قالب الانتهاء: {data.config.expiryTemplate ? data.config.expiryTemplateName || "جاهز" : "ناقص"} · قالب الترحيب:{" "}
                {data.config.welcomeTemplate ? data.config.welcomeTemplateName || "جاهز" : "ناقص"} · اللغة <code dir="ltr">{data.config.language}</code>
              </p>
              {data.config.missing.length ? (
                <p className="mt-2 break-words text-[12.5px] text-pen-dark" dir="ltr">
                  ناقص: {data.config.missing.join(" · ")}
                </p>
              ) : null}
            </div>

            <div className="rounded-xl border border-white/10 bg-sheet p-3.5">
              <p className="flex items-center gap-1.5 text-[12.5px] text-slate-400">
                <CalendarClock className="h-3.5 w-3.5" />
                التشغيل المجدول
              </p>
              <p className={`mt-1 text-[18px] font-semibold ${data.cronConfigured ? "text-tick" : "text-pen-dark"}`}>
                {data.cronConfigured ? "CRON_SECRET مضبوط" : "CRON_SECRET غير مضبوط"}
              </p>
              <p className="mt-1 text-[12.5px] leading-6 text-slate-500">
                المهمة المجدولة <code dir="ltr">netlify/functions/reminders.mjs</code> تعمل يوميًا 9:00 صباحًا (عمّان) وتنادي{" "}
                <code dir="ltr">/api/cron/reminders</code> بسر CRON_SECRET. يمكنك أيضًا تشغيلها يدويًا بالزر أعلاه.
              </p>
            </div>
          </section>

          <details className="rounded-xl border border-white/10 bg-sheet p-4 text-[13px] leading-7 text-slate-400">
            <summary className="cursor-pointer font-medium text-slate-200">كيف أضبط القوالب والمتغيرات؟</summary>
            <div className="mt-2 space-y-2">
              <p>
                في Meta Business Suite أنشئ قالبَي واتساب (فئة Utility) بالعربية بهذه الحقول بالترتيب:
              </p>
              <ul className="list-inside list-disc space-y-1">
                <li>
                  <code dir="ltr">WHATSAPP_TEMPLATE_EXPIRY</code> — {"{{1}}"} الاسم، {"{{2}}"} الأيام المتبقية، {"{{3}}"} تاريخ الانتهاء، {"{{4}}"} رابط الموقع.
                </li>
                <li>
                  <code dir="ltr">WHATSAPP_TEMPLATE_WELCOME</code> — {"{{1}}"} الاسم، {"{{2}}"} المفتاح، {"{{3}}"} عدد أيام الاشتراك، {"{{4}}"} رابط الموقع.
                </li>
              </ul>
              <p dir="ltr" className="rounded-md bg-white/[0.04] p-2 font-mono text-[12px]">
                WHATSAPP_TOKEN · WHATSAPP_PHONE_NUMBER_ID · WHATSAPP_TEMPLATE_EXPIRY · WHATSAPP_TEMPLATE_WELCOME ·
                WHATSAPP_TEMPLATE_LANG=ar · CRON_SECRET
              </p>
              <p>
                أضفها في Netlify → Environment variables ثم أعد النشر. إن تركتها فارغة ستبقى التذكيرات اليدوية
                (روابط واتساب) تعمل كما هي بلا أي تغيير.
              </p>
            </div>
          </details>

          <section className="rounded-xl border border-white/10 bg-sheet p-4 sm:p-5">
            <h3 className="text-[15px] font-semibold text-white">مفاتيح تنتهي خلال 3 أيام ({data.expiring.length})</h3>
            {data.expiringError ? (
              <p className="mt-2 text-[13px] text-pen-dark">{data.expiringError}</p>
            ) : data.expiring.length === 0 ? (
              <p className="mt-2 text-[13.5px] text-slate-400">ما في اشتراكات تنتهي خلال الأيام الثلاثة القادمة.</p>
            ) : (
              <ul className="mt-3 grid gap-2">
                {data.expiring.map((key) => {
                  const left = Math.max(0, Math.ceil((Date.parse(key.expires_at) - Date.now()) / 86_400_000));
                  return (
                    <li key={key.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-paper/40 px-3 py-2 text-[13.5px]">
                      <span className="text-white">{key.student_name}</span>
                      <span className="text-slate-400" dir="ltr">{key.phone || "بلا هاتف — لن يُرسل تلقائيًا"}</span>
                      <span className="text-slate-400">ينتهي {formatTime(key.expires_at)}</span>
                      <span className="rounded-full border border-gold/40 px-2 py-0.5 text-[12.5px] text-gold-light">متبقي {left} يوم</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-white/10 bg-sheet p-4 sm:p-5">
            <h3 className="text-[15px] font-semibold text-white">آخر الرسائل المرسلة</h3>
            {data.logsError ? (
              <p className="mt-2 text-[13.5px] leading-7 text-slate-400">{data.logsError}</p>
            ) : data.logs.length === 0 ? (
              <p className="mt-2 text-[13.5px] text-slate-400">ما في رسائل مسجّلة بعد.</p>
            ) : (
              <ul className="mt-3 grid gap-1.5 text-[13px]">
                {data.logs.map((log, index) => (
                  <li key={log.id ?? index} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 py-2 first:border-t-0">
                    <span className="text-slate-300">{log.access_keys?.student_name ?? log.key_id?.slice(0, 8) ?? "—"}</span>
                    <span className="text-slate-400">{KIND_LABEL[log.kind] ?? log.kind}</span>
                    <span className="text-slate-500">{log.channel ?? "whatsapp"} · {log.status ?? "sent"}</span>
                    <span className="text-slate-500">{formatTime(log.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : loading ? (
        <p className="flex items-center gap-2 text-[14px] text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          نقرأ حالة التذكيرات…
        </p>
      ) : null}
    </div>
  );
}
