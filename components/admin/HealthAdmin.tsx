"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, AlertTriangle, Database, Loader2, RefreshCw, Server, WifiOff } from "lucide-react";
import { buttonStyles } from "@/lib/ui";

interface ErrorRow {
  id?: string;
  created_at: string;
  source: string;
  code: string | null;
  message: string | null;
  status: number | null;
  provider: string | null;
  model: string | null;
}

interface HealthData {
  generatedAt: string;
  ai: { configured: boolean; provider: string; model: string };
  db: { ok: boolean; error: string | null };
  errors: {
    available: boolean;
    error: string | null;
    count24h: number;
    codeCounts: Record<string, number>;
    alert: string | null;
    recent: ErrorRow[];
  };
  reminders: {
    configured: boolean;
    expiryTemplate: boolean;
    welcomeTemplate: boolean;
    missing: string[];
  };
  cronConfigured: boolean;
}

function friendlyTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("ar-JO", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Amman" });
  } catch {
    return iso;
  }
}

function providerLabel(provider: string): string {
  if (provider === "gemini") return "Google Gemini";
  if (provider === "experiential") return "Experiential Labs";
  return "OpenAI-compatible";
}

export function HealthAdmin() {
  const [data, setData] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/health", { cache: "no-store" });
      const payload = (await response.json().catch(() => ({}))) as HealthData & { error?: string };
      if (response.status === 401) {
        window.location.reload();
        return;
      }
      if (!response.ok) throw new Error(payload.error ?? "تعذّر قراءة صحة النظام.");
      setData(payload);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذّر القراءة.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  return (
    <div className="grid gap-4">
      <section className="rounded-xl border border-white/10 bg-sheet p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-[17px] font-semibold text-white">
              <Activity className="h-4 w-4 text-brand" />
              صحة النظام
            </h2>
            <p className="mt-1 text-[13.5px] leading-7 text-slate-500">
              حالة مزوّد الذكاء الاصطناعي وقاعدة البيانات، وآخر الأخطاء المسجّلة خلال 24 ساعة.
              {data ? ` آخر تحديث: ${friendlyTime(data.generatedAt)}` : ""}
            </p>
          </div>
          <button type="button" onClick={() => void load()} disabled={loading} className={buttonStyles("secondary", "sm")}>
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            تحديث الآن
          </button>
        </div>
      </section>

      {error ? (
        <p role="alert" className="rounded-lg border border-rose-400/30 bg-rose-500/[0.07] p-3 text-[13.5px] text-pen-dark">
          {error}
        </p>
      ) : null}

      {data ? (
        <>
          {data.errors.alert ? (
            <p role="alert" className="flex items-start gap-2 rounded-lg border border-rose-400/30 bg-rose-500/[0.07] p-3 text-[14px] leading-7 text-pen-dark">
              <AlertTriangle className="mt-1.5 h-4 w-4 shrink-0" />
              {data.errors.alert}
            </p>
          ) : null}

          <section className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-sheet p-3.5">
              <p className="flex items-center gap-1.5 text-[12.5px] text-slate-400">
                <Server className="h-3.5 w-3.5" />
                مزوّد الذكاء الاصطناعي
              </p>
              <p className={`mt-1 text-[18px] font-semibold ${data.ai.configured ? "text-tick" : "text-pen-dark"}`}>
                {data.ai.configured ? "مضبوط" : "غير مضبوط"}
              </p>
              <p className="mt-1 break-all text-[12.5px] text-slate-500" dir="ltr">
                {providerLabel(data.ai.provider)} · {data.ai.model}
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-sheet p-3.5">
              <p className="flex items-center gap-1.5 text-[12.5px] text-slate-400">
                <Database className="h-3.5 w-3.5" />
                اتصال Supabase
              </p>
              <p className={`mt-1 text-[18px] font-semibold ${data.db.ok ? "text-tick" : "text-pen-dark"}`}>
                {data.db.ok ? "متصل" : "فشل الاتصال"}
              </p>
              <p className="mt-1 line-clamp-2 text-[12.5px] text-slate-500">{data.db.error ?? "قراءة ناجحة من access_keys"}</p>
            </div>

            <div className="rounded-xl border border-white/10 bg-sheet p-3.5">
              <p className="flex items-center gap-1.5 text-[12.5px] text-slate-400">
                <AlertTriangle className="h-3.5 w-3.5" />
                أخطاء آخر 24 ساعة
              </p>
              <p className="mt-1 text-[18px] font-semibold text-white">
                {data.errors.available ? data.errors.count24h : "—"}
              </p>
              <p className="mt-1 text-[12.5px] text-slate-500">
                {data.errors.available
                  ? Object.entries(data.errors.codeCounts)
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 3)
                      .map(([code, count]) => `${code} ×${count}`)
                      .join(" · ") || "ما في أخطاء مسجّلة"
                  : "سجل الأخطاء غير مفعّل"}
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-sheet p-3.5">
              <p className="flex items-center gap-1.5 text-[12.5px] text-slate-400">
                {data.reminders.configured ? <Activity className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
                تذكيرات واتساب
              </p>
              <p className={`mt-1 text-[18px] font-semibold ${data.reminders.configured ? "text-tick" : "text-pen-dark"}`}>
                {data.reminders.configured ? "مضبوطة" : "غير مضبوطة"}
              </p>
              <p className="mt-1 text-[12.5px] text-slate-500">
                قالب الانتهاء: {data.reminders.expiryTemplate ? "جاهز" : "ناقص"} · قالب الترحيب:{" "}
                {data.reminders.welcomeTemplate ? "جاهز" : "ناقص"} · الجدولة: {data.cronConfigured ? "مفعّلة" : "تحتاج CRON_SECRET"}
              </p>
            </div>
          </section>

          <section className="rounded-xl border border-white/10 bg-sheet p-4 sm:p-5">
            <h3 className="text-[15px] font-semibold text-white">آخر الأخطاء المسجّلة</h3>
            {!data.errors.available ? (
              <p className="mt-2 text-[13.5px] leading-7 text-slate-400">
                {data.errors.error ?? "سجل الأخطاء غير متاح."} شغّل ملف{" "}
                <code dir="ltr" className="rounded bg-white/10 px-1.5 py-0.5">supabase/migrations/20261217_improvements.sql</code>{" "}
                في SQL Editor ثم أعد التحميل.
              </p>
            ) : data.errors.recent.length === 0 ? (
              <p className="mt-2 text-[13.5px] text-slate-400">ما في أخطاء مسجّلة خلال آخر 24 ساعة ✅</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[640px] text-start text-[13px]">
                  <thead>
                    <tr className="text-slate-500">
                      <th className="p-2 text-start font-medium">الوقت</th>
                      <th className="p-2 text-start font-medium">المصدر</th>
                      <th className="p-2 text-start font-medium">الكود</th>
                      <th className="p-2 text-start font-medium">الرسالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.errors.recent.map((row, index) => (
                      <tr key={`${row.id ?? index}-${row.created_at}`} className="border-t border-white/10 align-top">
                        <td className="whitespace-nowrap p-2 text-slate-400">{friendlyTime(row.created_at)}</td>
                        <td className="p-2 text-slate-300">{row.source}</td>
                        <td className="p-2 text-slate-400" dir="ltr">
                          {row.code ?? "—"}
                          {row.status ? ` (${row.status})` : ""}
                        </td>
                        <td className="max-w-[30rem] break-words p-2 text-slate-400">
                          {row.message ?? "—"}
                          {row.provider || row.model ? (
                            <span className="block text-[12px] text-slate-500" dir="ltr">
                              {row.provider ?? ""} {row.model ?? ""}
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <p className="text-[12.5px] leading-6 text-slate-500">
            تُسجَّل هنا أخطاء مزوّد الذكاء الاصطناعي (بعد إعادة المصادقة/البيانات) والأخطاء غير المتوقعة في الخادم.
            أخطاء المستخدم المتوقعة مثل «كود اشتراك غير صحيح» لا تُسجَّل حتى لا تُغرق السجل.
          </p>
        </>
      ) : null}
    </div>
  );
}
