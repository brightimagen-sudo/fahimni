import { createHash, randomBytes } from "node:crypto";
import { sb } from "./admin";
import { AiError } from "./ai";
import { GOOGLE_CLIENT_ID } from "@/lib/socialPublic";

/** تسجيل الدخول بجوجل (ID Token) + جلسة موقّعة + ربط المفتاح بالحساب والجهاز. */

export const GOOGLE_COOKIE = "fhm_google";
const SESSION_DAYS = 30;

export interface GoogleAccountRow {
  id: string;
  google_sub: string;
  email: string;
  name: string;
  picture: string | null;
  last_seen_at: string | null;
  studying: boolean;
  created_at: string;
  last_login_at: string;
}

export interface BoundKeyRow {
  id: string;
  code: string;
  is_active: boolean | null;
  expires_at: string | null;
}

interface BindingRow {
  key_id: string;
  google_account_id: string;
  device_hash: string;
  bound_at: string;
  last_used_at: string;
}

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createGoogleSession(accountId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await sb("google_sessions", {
    method: "POST",
    prefer: "return=representation",
    body: {
      token_hash: hashSessionToken(token),
      google_account_id: accountId,
      expires_at: new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    },
  });
  return token;
}

export async function endGoogleSession(request: Request): Promise<void> {
  const token = readCookie(request, GOOGLE_COOKIE);
  if (!/^[a-f0-9]{64}$/.test(token)) return;
  await sb(`google_sessions?token_hash=eq.${hashSessionToken(token)}`, { method: "DELETE" }).catch(() => {});
}

export function googleCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}

function readCookie(request: Request, name: string): string {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return "";
      }
    }
  }
  return "";
}

export async function getGoogleSession(request: Request): Promise<GoogleAccountRow | null> {
  const token = readCookie(request, GOOGLE_COOKIE);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const sessions = await sb<Array<{ google_account_id: string }>>(
    `google_sessions?token_hash=eq.${hashSessionToken(token)}&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=google_account_id&limit=1`,
  );
  const accountId = sessions?.[0]?.google_account_id;
  if (!accountId) return null;
  const rows = await sb<GoogleAccountRow[]>(
    `google_accounts?id=eq.${accountId}&select=id,google_sub,email,name,picture,last_seen_at,studying,created_at,last_login_at&limit=1`,
  );
  return rows?.[0] ?? null;
}

export async function requireGoogleSession(request: Request): Promise<GoogleAccountRow> {
  const account = await getGoogleSession(request);
  if (!account) {
    throw new AiError("سجّل الدخول بحساب جوجل أولًا.", { code: "GOOGLE_REQUIRED", status: 401 });
  }
  return account;
}

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
}

/** تحقق من ID Token عند Google نفسه + تطابق الـaudience والبريد الموثّق. */
export async function verifyGoogleIdToken(credential: string): Promise<GoogleProfile> {
  if (!credential || credential.length > 6000) {
    throw new AiError("تسجيل الدخول بجوجل غير مكتمل. أعد المحاولة.", { code: "GOOGLE_TOKEN_INVALID", status: 401 });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let payload: Record<string, unknown>;
  try {
    const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new AiError("تعذّر التحقق من حساب جوجل. أعد المحاولة.", { code: "GOOGLE_TOKEN_INVALID", status: 401 });
    }
    payload = (await response.json()) as Record<string, unknown>;
  } catch (error) {
    if (error instanceof AiError) throw error;
    throw new AiError("تعذّر الاتصال بجوجل للتحقق الآن. أعد المحاولة بعد قليل.", {
      code: "GOOGLE_VERIFY_FAILED",
      status: 503,
    });
  } finally {
    clearTimeout(timer);
  }

  const aud = typeof payload.aud === "string" ? payload.aud : "";
  const iss = typeof payload.iss === "string" ? payload.iss : "";
  const exp = typeof payload.exp === "number" ? payload.exp : Number(payload.exp);
  const sub = typeof payload.sub === "string" ? payload.sub : "";
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const emailVerified = payload.email_verified === true || payload.email_verified === "true";
  if (
    aud !== GOOGLE_CLIENT_ID ||
    !["accounts.google.com", "https://accounts.google.com"].includes(iss) ||
    !Number.isFinite(exp) ||
    exp * 1000 <= Date.now() ||
    !sub ||
    !email ||
    !emailVerified
  ) {
    throw new AiError("حساب جوجل غير صالح أو غير موثّق. أعد المحاولة.", { code: "GOOGLE_TOKEN_INVALID", status: 401 });
  }
  return {
    sub,
    email,
    name: typeof payload.name === "string" && payload.name.trim() ? payload.name.trim().slice(0, 100) : email.split("@")[0],
    picture: typeof payload.picture === "string" ? payload.picture.slice(0, 500) : null,
  };
}

export async function upsertGoogleAccount(profile: GoogleProfile): Promise<GoogleAccountRow> {
  const now = new Date().toISOString();
  const select = "id,google_sub,email,name,picture,last_seen_at,studying,created_at,last_login_at";
  const existing = await sb<GoogleAccountRow[]>(
    `google_accounts?google_sub=eq.${encodeURIComponent(profile.sub)}&select=${select}&limit=1`,
  );
  if (existing?.[0]) {
    const updated = await sb<GoogleAccountRow[]>(
      `google_accounts?id=eq.${existing[0].id}&select=${select}`,
      { method: "PATCH", prefer: "return=representation", body: { email: profile.email, name: profile.name, picture: profile.picture, last_login_at: now } },
    );
    return updated?.[0] ?? existing[0];
  }
  try {
    const inserted = await sb<GoogleAccountRow[]>("google_accounts", {
      method: "POST",
      prefer: "return=representation",
      body: { google_sub: profile.sub, email: profile.email, name: profile.name, picture: profile.picture, last_login_at: now },
    });
    if (inserted?.[0]) return inserted[0];
  } catch (error) {
    if (!(error instanceof AiError && error.code === "DB_CONFLICT")) throw error;
  }
  const fallback = await sb<GoogleAccountRow[]>(
    `google_accounts?or=(google_sub.eq.${encodeURIComponent(profile.sub)},email.eq.${encodeURIComponent(profile.email)})&select=${select}&limit=1`,
  );
  if (fallback?.[0]) {
    const updated = await sb<GoogleAccountRow[]>(`google_accounts?id=eq.${fallback[0].id}&select=${select}`, {
      method: "PATCH",
      prefer: "return=representation",
      body: { google_sub: profile.sub, email: profile.email, name: profile.name, picture: profile.picture, last_login_at: now },
    });
    return updated?.[0] ?? fallback[0];
  }
  throw new AiError("تعذّر إنشاء الحساب الآن. أعد المحاولة.", { code: "DB_ERROR", status: 502 });
}

export function publicGoogleUser(account: GoogleAccountRow) {
  return { id: account.id, email: account.email, name: account.name, picture: account.picture };
}

export function normalizeAccessCode(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase().slice(0, 64);
}

export function hashDeviceId(deviceId: string): string {
  return createHash("sha256").update(`fahimni-google-device:${deviceId.trim()}`).digest("hex");
}

export async function findKeyRowByCode(code: string): Promise<(BoundKeyRow & { student_name?: string | null }) | null> {
  if (!/^[A-Z0-9-]{6,64}$/.test(code)) return null;
  const rows = await sb<Array<BoundKeyRow & { student_name?: string | null }>>(
    `access_keys?code=eq.${encodeURIComponent(code)}&select=id,code,is_active,expires_at,student_name&limit=1`,
  );
  return rows?.[0] ?? null;
}

async function getBinding(keyId: string): Promise<BindingRow | null> {
  const rows = await sb<BindingRow[]>(
    `key_google_bindings?key_id=eq.${keyId}&select=key_id,google_account_id,device_hash,bound_at,last_used_at&limit=1`,
  );
  return rows?.[0] ?? null;
}

function bindingErrorMessage(binding: BindingRow, accountId: string, deviceHash: string): { code: string; message: string; status: number } | null {
  if (binding.google_account_id !== accountId) {
    return {
      code: "KEY_BOUND_OTHER_GOOGLE",
      message: "هذا المفتاح مربوط بحساب جوجل ثانٍ. سجّل الدخول بنفس الحساب الأصلي أو تواصل مع الدعم لفكّ الربط.",
      status: 409,
    };
  }
  if (binding.device_hash !== deviceHash) {
    return {
      code: "KEY_BOUND_OTHER_DEVICE",
      message: "هذا المفتاح مربوط بجهاز ثانٍ، وما بينفع تستخدمه من هذا الجهاز.",
      status: 409,
    };
  }
  return null;
}

export async function linkKeyToGoogle(
  account: GoogleAccountRow,
  rawCode: string,
  deviceId: string,
): Promise<BoundKeyRow> {
  const code = normalizeAccessCode(rawCode);
  const device = deviceId.trim();
  if (device.length < 8 || device.length > 80) {
    throw new AiError("تعذّر التعرف على الجهاز. أعد تحميل الصفحة ثم حاول مجددًا.", {
      code: "DEVICE_REQUIRED",
      status: 400,
    });
  }
  const key = await findKeyRowByCode(code);
  if (!key) {
    throw new AiError("مفتاح الاشتراك غير صحيح. تأكد من نسخه كاملًا.", { code: "KEY_INVALID", status: 401 });
  }
  if (key.is_active === false) {
    throw new AiError("هذا المفتاح موقوف. تواصل مع إدارة الموقع.", { code: "KEY_DISABLED", status: 403 });
  }
  const deviceHash = hashDeviceId(device);
  let binding = await getBinding(key.id);
  if (!binding) {
    try {
      const rows = await sb<BindingRow[]>("key_google_bindings", {
        method: "POST",
        prefer: "return=representation",
        body: { key_id: key.id, google_account_id: account.id, device_hash: deviceHash, last_used_at: new Date().toISOString() },
      });
      binding = rows?.[0] ?? null;
    } catch (error) {
      if (!(error instanceof AiError && error.code === "DB_CONFLICT")) throw error;
      binding = await getBinding(key.id);
    }
  }
  if (!binding) throw new AiError("تعذّر ربط المفتاح. أعد المحاولة.", { code: "DB_ERROR", status: 502 });
  const problem = bindingErrorMessage(binding, account.id, deviceHash);
  if (problem) throw new AiError(problem.message, { code: problem.code, status: problem.status });
  await sb(`key_google_bindings?key_id=eq.${key.id}`, {
    method: "PATCH",
    body: { last_used_at: new Date().toISOString() },
  }).catch(() => {});
  return key;
}

/** يتأكد أن المفتاح المرفق بالطلب مربوط فعلًا بحساب جوجل هذا والجهاز هذا. */
export async function requireBoundKey(request: Request, account: GoogleAccountRow): Promise<BoundKeyRow> {
  const code = normalizeAccessCode(request.headers.get("x-access-key") ?? "");
  const device = (request.headers.get("x-device-id") ?? "").trim();
  if (!code) {
    throw new AiError("أدخل مفتاح الاشتراك للمتابعة.", { code: "ACCESS_REQUIRED", status: 401 });
  }
  if (device.length < 8 || device.length > 80) {
    throw new AiError("تعذّر التعرف على الجهاز. أعد تحميل الصفحة.", { code: "ACCESS_DEVICE_REQUIRED", status: 400 });
  }
  const key = await findKeyRowByCode(code);
  if (!key) {
    throw new AiError("مفتاح الاشتراك غير صحيح. تأكد من نسخه كاملًا.", { code: "ACCESS_INVALID", status: 401 });
  }
  if (key.is_active === false) {
    throw new AiError("هذا المفتاح موقوف. تواصل مع إدارة الموقع.", { code: "ACCESS_DISABLED", status: 403 });
  }
  const binding = await getBinding(key.id);
  if (!binding) {
    throw new AiError("اربط مفتاحك بحساب جوجل أولًا من صفحة الدخول.", { code: "ACCESS_GOOGLE_UNBOUND", status: 403 });
  }
  if (binding.google_account_id !== account.id) {
    throw new AiError("هذا المفتاح مربوط بحساب جوجل ثانٍ. سجّل الدخول بالحساب الأصلي.", {
      code: "ACCESS_GOOGLE_MISMATCH",
      status: 403,
    });
  }
  if (binding.device_hash !== hashDeviceId(device)) {
    throw new AiError("هذا المفتاح مربوط بجهاز ثانٍ، وما بينفع تستخدمه من هذا الجهاز.", {
      code: "ACCESS_GOOGLE_DEVICE_MISMATCH",
      status: 403,
    });
  }
  return key;
}
