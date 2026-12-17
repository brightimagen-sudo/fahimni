import { NextResponse } from "next/server";
import {
  GOOGLE_COOKIE,
  createGoogleSession,
  googleCookieOptions,
  publicGoogleUser,
  upsertGoogleAccount,
  verifyGoogleIdToken,
} from "@/lib/server/googleAuth";
import { getRequestSize, handleRouteError, jsonError, readJsonObject } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** تسجيل الدخول بجوجل: يتحقق من ID Token، ينشئ/يحدّث الحساب، ويضع جلسة موقّعة HttpOnly. */
export async function POST(request: Request) {
  try {
    if (getRequestSize(request) > 20_000) return jsonError("طلب كبير جدًا.", 413, "PAYLOAD_TOO_LARGE");
    const body = await readJsonObject(request);
    if (!body) return jsonError("طلب غير صالح.", 400, "INVALID_JSON");
    const credential = typeof body.credential === "string" ? body.credential : "";
    const profile = await verifyGoogleIdToken(credential);
    const account = await upsertGoogleAccount(profile);
    const response = NextResponse.json(
      { ok: true, user: publicGoogleUser(account) },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(GOOGLE_COOKIE, await createGoogleSession(account.id), googleCookieOptions());
    return response;
  } catch (error) {
    return handleRouteError(error, "auth-google");
  }
}
