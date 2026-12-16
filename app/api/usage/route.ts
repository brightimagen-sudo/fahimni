import { NextResponse } from "next/server";
import { requireAccess } from "@/lib/server/access";
import { sb } from "@/lib/server/admin";
import { handleRouteError } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function ammanToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Amman" });
}

/** يعيد للطالب كم استخدم اليوم من حده اليومي. لا يحسب هذا الطلب نفسه ضمن الاستخدام. */
export async function GET(request: Request) {
  try {
    await requireAccess(request);
    const code = (request.headers.get("x-access-key") ?? "").replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z0-9-]{6,64}$/.test(code)) {
      return NextResponse.json({ limit: null, used: 0 }, { headers: { "Cache-Control": "no-store" } });
    }
    const rows = await sb<{ daily_ai_limit: number; key_usage?: { day: string; ai_calls: number }[] }[]>(
      `access_keys?code=eq.${encodeURIComponent(code)}&select=daily_ai_limit,key_usage(day,ai_calls)&key_usage.day=eq.${ammanToday()}&limit=1`,
    );
    const row = rows?.[0];
    return NextResponse.json(
      { limit: row?.daily_ai_limit ?? null, used: row?.key_usage?.[0]?.ai_calls ?? 0 },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleRouteError(error, "usage");
  }
}
