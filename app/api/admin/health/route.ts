import { NextResponse } from "next/server";
import { requireAdmin, sb } from "@/lib/server/admin";
import { handleRouteError } from "@/lib/server/api";
import { getAiStatus } from "@/lib/server/ai";
import { getReminderConfig } from "@/lib/server/reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

/** صحة النظام: مزوّد AI + اتصال Supabase + آخر أخطاء 24 ساعة + تنبيه عند التكرار. */
export async function GET(request: Request) {
  try {
    requireAdmin(request);

    const ai = getAiStatus();

    let dbOk = true;
    let dbError: string | null = null;
    try {
      await sb("access_keys?select=id&limit=1");
    } catch (error) {
      dbOk = false;
      dbError = error instanceof Error ? error.message : "خطأ غير معروف";
    }

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    let errors: ErrorRow[] = [];
    let errorsAvailable = true;
    let errorsError: string | null = null;
    try {
      errors =
        (await sb<ErrorRow[]>(
          `error_logs?select=id,created_at,source,code,message,status,provider,model&created_at=gte.${encodeURIComponent(since)}&order=created_at.desc&limit=200`,
        )) ?? [];
    } catch {
      errorsAvailable = false;
      errorsError =
        "جدول error_logs غير موجود أو تعذّرت قراءته. شغّل ملف SQL المرفق في supabase/migrations.";
    }

    const codeCounts: Record<string, number> = {};
    for (const row of errors) {
      const code = row.code || "UNKNOWN";
      codeCounts[code] = (codeCounts[code] ?? 0) + 1;
    }
    const topEntry = Object.entries(codeCounts).sort((a, b) => b[1] - a[1])[0];
    let alert: string | null = null;
    if (errorsAvailable) {
      if (errors.length >= 10) {
        alert = `سُجّل ${errors.length} خطأ خلال آخر 24 ساعة — راجع السجل أدناه.`;
      } else if (topEntry && topEntry[1] >= 5) {
        alert = `تكرر الخطأ «${topEntry[0]}» ${topEntry[1]} مرات خلال آخر 24 ساعة.`;
      }
    }

    const reminders = getReminderConfig();

    return NextResponse.json(
      {
        generatedAt: new Date().toISOString(),
        ai,
        db: { ok: dbOk, error: dbError },
        errors: {
          available: errorsAvailable,
          error: errorsError,
          count24h: errors.length,
          codeCounts,
          alert,
          recent: errors.slice(0, 30),
        },
        reminders: {
          configured: reminders.configured,
          expiryTemplate: reminders.expiryTemplate,
          welcomeTemplate: reminders.welcomeTemplate,
          missing: reminders.missing,
        },
        cronConfigured: Boolean((process.env.CRON_SECRET ?? "").trim()),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleRouteError(error, "admin-health");
  }
}
