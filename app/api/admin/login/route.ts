import { NextResponse } from "next/server";
import { ADMIN_COOKIE, checkPassword, createSession } from "@/lib/server/admin";
import { handleRouteError, jsonError } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const attempts = new Map<string, { count: number; until: number }>();

function clientIp(request: Request): string {
  return (request.headers.get("x-nf-client-connection-ip") ?? request.headers.get("x-forwarded-for") ?? "unknown")
    .split(",")[0]
    .trim();
}

export async function POST(request: Request) {
  try {
    const ip = clientIp(request);
    const record = attempts.get(ip);
    if (record && record.until > Date.now()) {
      return jsonError("محاولات كثيرة. انتظر عشر دقائق ثم أعد المحاولة.", 429, "ADMIN_LOCKED");
    }

    let password = "";
    try {
      const body = (await request.json()) as { password?: unknown };
      password = typeof body.password === "string" ? body.password : "";
    } catch {
      /* ignore */
    }

    if (!password || !checkPassword(password)) {
      const count = (record?.count ?? 0) + 1;
      attempts.set(ip, { count, until: count >= 5 ? Date.now() + 10 * 60 * 1000 : 0 });
      await new Promise((resolve) => setTimeout(resolve, 700));
      return jsonError("كلمة السر غير صحيحة.", 401, "ADMIN_BAD_PASSWORD");
    }

    attempts.delete(ip);
    const session = createSession();
    const response = NextResponse.json({ ok: true });
    response.cookies.set({
      name: ADMIN_COOKIE,
      value: session.value,
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: session.maxAge,
    });
    return response;
  } catch (error) {
    return handleRouteError(error, "admin-login");
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set({ name: ADMIN_COOKIE, value: "", path: "/", maxAge: 0 });
  return response;
}
