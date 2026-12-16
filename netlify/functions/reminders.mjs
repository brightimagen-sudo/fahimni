/**
 * Netlify Scheduled Function: تنادي مسار التذكيرات في الموقع كل يوم 6:00 UTC (9:00 صباحًا في عمّان).
 * تحتاج متغيرات البيئة: CRON_SECRET (نفسه في الموقع)، وWhatsApp Cloud API (انظر .env.example).
 * إن لم يكن CRON_SECRET مضبوطًا فلا يفعل شيئًا (تذكيرات الأدمن تعمل بضغطة يدوية فقط).
 */
export const config = { schedule: "0 6 * * *" };

export default async function runReminders() {
  const base = (process.env.URL || process.env.DEPLOY_PRIME_URL || "").replace(/\/+$/, "");
  const secret = (process.env.CRON_SECRET || "").trim();
  if (!base || !secret) {
    console.warn("[fahimni][reminders-schedule] URL or CRON_SECRET is missing — skipped");
    return new Response(JSON.stringify({ ok: false, error: "not-configured" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  try {
    const response = await fetch(`${base}/api/cron/reminders`, {
      headers: { Authorization: `Bearer ${secret}` },
    });
    const text = await response.text();
    console.log(`[fahimni][reminders-schedule] ${response.status} ${text.slice(0, 500)}`);
    return new Response(text || "{}", {
      status: response.ok ? 200 : 502,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[fahimni][reminders-schedule]", error);
    return new Response(JSON.stringify({ ok: false, error: "request-failed" }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    });
  }
}
