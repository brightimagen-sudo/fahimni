import { NextResponse } from "next/server";
import { linkKeyToGoogle, publicGoogleUser, requireGoogleSession } from "@/lib/server/googleAuth";
import { getRequestSize, handleRouteError, jsonError, readJsonObject } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** يربط مفتاح الاشتراك بحساب جوجل المسجّل وجهازه الحالي (ويتحقق من عدم وجود ربط مخالف). */
export async function POST(request: Request) {
  try {
    const account = await requireGoogleSession(request);
    if (getRequestSize(request) > 10_000) return jsonError("طلب كبير جدًا.", 413, "PAYLOAD_TOO_LARGE");
    const body = await readJsonObject(request);
    if (!body) return jsonError("طلب غير صالح.", 400, "INVALID_JSON");
    const accessKey = typeof body.accessKey === "string" ? body.accessKey : "";
    const deviceId =
      typeof body.deviceId === "string" ? body.deviceId : (request.headers.get("x-device-id") ?? "");
    if (!accessKey.trim()) return jsonError("اكتب مفتاح الاشتراك أولًا.", 400, "KEY_REQUIRED");
    const key = await linkKeyToGoogle(account, accessKey, deviceId);
    return NextResponse.json(
      { ok: true, user: publicGoogleUser(account), key: { code: key.code, expiresAt: key.expires_at } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleRouteError(error, "auth-link-key");
  }
}
