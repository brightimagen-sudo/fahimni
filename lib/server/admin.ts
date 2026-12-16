import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { AiError } from "./ai";

/**
 * أدوات لوحة التحكم (/admin): كلمة سر المدير + جلسة موقّعة + اتصال Supabase.
 * كل شيء هنا يعمل على الخادم فقط.
 */
export const ADMIN_COOKIE = "fhm_admin";
const SESSION_HOURS = 12;

function adminPassword(): string {
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (password.length < 8) {
    throw new AiError("كلمة سر لوحة التحكم غير مضبوطة (المتغير ADMIN_PASSWORD، 8 أحرف على الأقل).", {
      code: "ADMIN_NOT_CONFIGURED",
      status: 503,
    });
  }
  return password;
}

function secret(): string {
  return `${adminPassword()}|${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""}`;
}

function sign(exp: number): string {
  return createHmac("sha256", secret()).update(String(exp)).digest("hex");
}

export function checkPassword(input: string): boolean {
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(adminPassword()).digest();
  return timingSafeEqual(a, b);
}

export function createSession(): { value: string; maxAge: number } {
  const exp = Date.now() + SESSION_HOURS * 3600 * 1000;
  return { value: `${exp}.${sign(exp)}`, maxAge: SESSION_HOURS * 3600 };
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

export function requireAdmin(request: Request): void {
  const value = readCookie(request, ADMIN_COOKIE);
  const [expText, sig] = value.split(".");
  const exp = Number(expText);
  let ok = false;
  if (sig && Number.isFinite(exp) && exp > Date.now()) {
    const expected = Buffer.from(sign(exp));
    const got = Buffer.from(sig);
    ok = expected.length === got.length && timingSafeEqual(expected, got);
  }
  if (!ok) {
    throw new AiError("انتهت جلسة الإدارة. سجّل الدخول من جديد.", { code: "ADMIN_REQUIRED", status: 401 });
  }
}

/** استدعاء Supabase REST بمفتاح الخدمة (الخادم فقط). */
export async function sb<T = unknown>(
  path: string,
  init: { method?: string; body?: unknown; prefer?: string } = {},
): Promise<T> {
  const url = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!url || !key) {
    throw new AiError("اتصال Supabase غير مضبوط على الخادم.", { code: "DB_NOT_CONFIGURED", status: 503 });
  }
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    apikey: key,
  };
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
  if (init.prefer) headers.Prefer = init.prefer;

  const response = await fetch(`${url}/rest/v1/${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("[fahimni][admin][db]", response.status, detail.slice(0, 300));
    const conflict = response.status === 409;
    throw new AiError(conflict ? "قيمة مكررة." : "تعذّر تنفيذ العملية على قاعدة البيانات.", {
      code: conflict ? "DB_CONFLICT" : "DB_ERROR",
      status: conflict ? 409 : 502,
    });
  }
  if (response.status === 204) return null as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}

/** استدعاء دالة PostgreSQL عبر PostgREST (للمنطق الذرّي مثل النقاط). */
export async function sbRpc<T = unknown>(fn: string, payload: Record<string, unknown>): Promise<T> {
  const url = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!url || !key) {
    throw new AiError("اتصال Supabase غير مضبوط على الخادم.", { code: "DB_NOT_CONFIGURED", status: 503 });
  }
  const headers: Record<string, string> = { "Content-Type": "application/json", apikey: key };
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
  let response: Response;
  try {
    response = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      cache: "no-store",
    });
  } catch (error) {
    console.error("[fahimni][rpc]", fn, error);
    throw new AiError("تعذّر الاتصال بقاعدة البيانات الآن. أعد المحاولة بعد قليل.", {
      code: "DB_ERROR",
      status: 503,
    });
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("[fahimni][rpc]", fn, response.status, detail.slice(0, 400));
    throw new AiError("تعذّر تنفيذ العملية على قاعدة البيانات.", { code: "DB_ERROR", status: 502 });
  }
  return (await response.json()) as T;
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** FHM-XXXX-XXXX-XXXX بأحرف غير متشابهة. */
export function generateKeyCode(): string {
  let out = "FHM";
  for (let i = 0; i < 12; i += 1) {
    if (i % 4 === 0) out += "-";
    out += ALPHABET[randomInt(0, ALPHABET.length)];
  }
  return out;
}
