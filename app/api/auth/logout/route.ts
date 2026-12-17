import { NextResponse } from "next/server";
import { GOOGLE_COOKIE, endGoogleSession, googleCookieOptions } from "@/lib/server/googleAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  await endGoogleSession(request);
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(GOOGLE_COOKIE, "", { ...googleCookieOptions(), maxAge: 0 });
  return response;
}
