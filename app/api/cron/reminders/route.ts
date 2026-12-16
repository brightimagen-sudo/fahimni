import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/server/api";
import { runDueReminders } from "@/lib/server/reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(request: Request): "ok" | "bad" | "not-configured" {
  const secret = (process.env.CRON_SECRET ?? "").trim();
  if (!secret) return "not-configured";
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : (request.headers.get("x-cron-secret") ?? "").trim();
  if (!token) return "bad";
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b) ? "ok" : "bad";
}

/**
 * مهمة التذكيرات المجدولة: يهتف بها Netlify Scheduled Function (netlify/functions/reminders.mjs)
 * أو أي cron خارجي: Authorization: Bearer $CRON_SECRET.
 */
export async function GET(request: Request) {
  const auth = authorized(request);
  if (auth === "not-configured") return jsonError("CRON_SECRET غير مضبوط على الخادم.", 503, "CRON_NOT_CONFIGURED");
  if (auth === "bad") return jsonError("غير مصرح.", 401, "UNAUTHORIZED");

  try {
    const result = await runDueReminders();
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[fahimni][cron-reminders]", error);
    return jsonError("تعذّر تشغيل التذكيرات.", 500, "CRON_FAILED");
  }
}
