import { NextResponse } from "next/server";
import { getGoogleSession, publicGoogleUser } from "@/lib/server/googleAuth";
import { handleRouteError } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** يعيد بيانات جلسة جوجل الحالية إن وُجدت. */
export async function GET(request: Request) {
  try {
    const account = await getGoogleSession(request);
    if (!account) {
      return NextResponse.json({ ok: false, user: null }, { status: 401, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ ok: true, user: publicGoogleUser(account) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleRouteError(error, "auth-me");
  }
}
