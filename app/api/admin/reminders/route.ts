import { NextResponse } from "next/server";
import { requireAdmin, sb } from "@/lib/server/admin";
import { handleRouteError, readJsonObject, jsonError } from "@/lib/server/api";
import { getReminderConfig, runDueReminders } from "@/lib/server/reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY_MS = 86_400_000;

/** حالة إعداد التذكيرات + المفاتيح التي تنتهي خلال 3 أيام + آخر سجل إرسال. */
export async function GET(request: Request) {
  try {
    requireAdmin(request);
    const config = getReminderConfig();
    const now = Date.now();
    let expiring: unknown[] = [];
    let expiringError: string | null = null;
    try {
      expiring =
        (await sb(
          `access_keys?select=id,student_name,phone,expires_at,is_active&is_active=eq.true&expires_at=gt.${encodeURIComponent(
            new Date(now).toISOString(),
          )}&expires_at=lte.${encodeURIComponent(
            new Date(now + 3 * DAY_MS).toISOString(),
          )}&order=expires_at.asc&limit=200`,
        )) ?? [];
    } catch (error) {
      expiringError = error instanceof Error ? error.message : "تعذّر جلب المفاتيح";
    }

    let logs: unknown[] = [];
    let logsError: string | null = null;
    try {
      logs =
        (await sb(
          "reminder_log?select=*,access_keys(student_name,phone)&order=created_at.desc&limit=50",
        )) ?? [];
    } catch {
      try {
        logs = (await sb("reminder_log?select=*&order=created_at.desc&limit=50")) ?? [];
      } catch {
        logsError = "جدول reminder_log غير موجود — شغّل ملف SQL المرفق في supabase/migrations.";
      }
    }

    return NextResponse.json(
      {
        config: {
          configured: config.configured,
          expiryTemplate: config.expiryTemplate,
          welcomeTemplate: config.welcomeTemplate,
          language: config.language,
          siteUrl: config.siteUrl,
          expiryTemplateName: config.expiryTemplateName,
          welcomeTemplateName: config.welcomeTemplateName,
          missing: config.missing,
        },
        cronConfigured: Boolean((process.env.CRON_SECRET ?? "").trim()),
        expiring,
        expiringError,
        logs,
        logsError,
        now: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleRouteError(error, "admin-reminders");
  }
}

/** تشغيل تمريرة التذكيرات المستحقة الآن (نفس ما تفعله المهمة المجدولة). */
export async function POST(request: Request) {
  try {
    requireAdmin(request);
    const body = await readJsonObject(request);
    if (!body || body.action !== "run") {
      return jsonError("إجراء غير معروف.", 400, "BAD_REQUEST");
    }
    const result = await runDueReminders();
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleRouteError(error, "admin-reminders-run");
  }
}
