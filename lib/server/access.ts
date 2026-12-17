import { AiError } from "./ai";
import { sb, sbRpc } from "./admin";
import { requireBoundKey, requireGoogleSession } from "./googleAuth";
import { normalizePointServices, POINTS_POLICY, type PointServiceId } from "@/lib/points";

/**
 * التحقق من مفتاح الاشتراك عبر Supabase (دالة verify_access_key).
 * يعمل على الخادم فقط، ويستخدم SUPABASE_SERVICE_ROLE_KEY الذي لا يصل للمتصفح أبدًا.
 *
 * يدعم أيضًا «باقة الخدمتين المجانية»: إذا انتهى الاشتراك وكان للمفتاح استبدال
 * خدمات فعّال (7 أيام)، نسمح فقط بالخدمتين المختارتين + حد عادل للذكاء الاصطناعي.
 */
export interface AccessInfo {
  ok: true;
  expiresAt: string;
  daysLeft: number;
  /** full = اشتراك/تجربة نشطة (كل الخدمات) · services = باقة خدمات مجانية محددة. */
  mode: "full" | "services";
  services: PointServiceId[];
  /** مفتاح الخدمة الداخلي (لباقة الخدمات فقط). */
  keyId?: string;
}

interface RpcResult {
  ok?: boolean;
  reason?: string;
  expires_at?: string;
  days_left?: number;
}

const MESSAGES: Record<string, { text: string; status: number }> = {
  invalid: { text: "مفتاح الاشتراك غير صحيح. تأكد من نسخه كاملًا.", status: 401 },
  expired: { text: "انتهى اشتراكك. جدّد الاشتراك ليعمل المفتاح من جديد.", status: 401 },
  disabled: { text: "هذا المفتاح موقوف. تواصل مع إدارة الموقع.", status: 401 },
  device_limit: {
    text: "وصل المفتاح للحد الأقصى من الأجهزة. تواصل مع إدارة الموقع لتصفير الأجهزة.",
    status: 403,
  },
  daily_limit: { text: "وصلت للحد اليومي لاستخدام الذكاء الاصطناعي. جرّب غدًا.", status: 429 },
  device_required: { text: "تعذّر التعرف على الجهاز. أعد تحميل الصفحة.", status: 400 },
};

const SERVICE_NOT_INCLUDED =
  "هذه الخدمة غير مشمولة في باقة الخدمتين المجانية الحالية. اختر خدماتك من «نقاط فَهِّمني» أو جدّد اشتراكك.";

function readHeader(request: Request, name: string, max: number): string {
  return (request.headers.get(name) ?? "").trim().slice(0, max);
}

async function verifyKeyRpc(code: string, device: string, countAi: boolean): Promise<RpcResult> {
  const url = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!url || !serviceKey) {
    throw new AiError("نظام الاشتراك غير مضبوط على الخادم بعد.", {
      code: "ACCESS_NOT_CONFIGURED",
      status: 503,
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${url}/rest/v1/rpc/verify_access_key`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        // المفاتيح القديمة (eyJ...) تحتاج Authorization؛ المفاتيح الجديدة (sb_secret_...) لا تحتاجه
        ...(serviceKey.startsWith("eyJ") ? { Authorization: `Bearer ${serviceKey}` } : {}),
      },
      body: JSON.stringify({ p_code: code, p_device: device, p_count_ai: countAi }),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`supabase ${response.status}`);
    return (await response.json()) as RpcResult;
  } catch (error) {
    console.error("[fahimni][access]", error);
    throw new AiError("تعذّر التحقق من الاشتراك الآن. أعد المحاولة بعد قليل.", {
      code: "ACCESS_CHECK_FAILED",
      status: 503,
    });
  } finally {
    clearTimeout(timer);
  }
}

interface PassInfo {
  keyId: string;
  services: PointServiceId[];
  expiresAt: string;
  daysLeft: number;
}

/** يبحث عن استبدال «خدمتين مجانًا» فعّال لمفتاح ما (يُستخدم عند انتهاء الاشتراك فقط). */
async function loadActivePass(code: string): Promise<PassInfo | null> {
  if (!/^[A-Z0-9-]{6,64}$/.test(code)) return null;
  const rows = await sb<Array<{ id: string; is_active: boolean | null }>>(
    `access_keys?code=eq.${encodeURIComponent(code)}&select=id,is_active&limit=1`,
  );
  const key = rows?.[0];
  if (!key || key.is_active === false) return null;

  const nowIso = new Date().toISOString();
  const passes = await sb<Array<{ services: string[] | null; expires_at: string | null }>>(
    `point_redemptions?key_id=eq.${key.id}&reward=eq.services2&expires_at=gt.${encodeURIComponent(nowIso)}&select=services,expires_at&limit=20`,
  );
  if (!passes || passes.length === 0) return null;

  let services: PointServiceId[] = [];
  let expiresAt = "";
  for (const pass of passes) {
    for (const service of normalizePointServices(pass.services)) {
      if (!services.includes(service)) services = [...services, service];
    }
    if (pass.expires_at && (!expiresAt || Date.parse(pass.expires_at) > Date.parse(expiresAt))) {
      expiresAt = pass.expires_at;
    }
  }
  if (services.length === 0 || !expiresAt) return null;
  const daysLeft = Math.max(1, Math.ceil((Date.parse(expiresAt) - Date.now()) / 86_400_000));
  return { keyId: key.id, services, expiresAt, daysLeft };
}

/** حلّ صلاحية الطلب: اشتراك/تجربة نشطة، أو باقة خدمات فعّالة. يرمي خطأً عربيًا عند الرفض. */
export async function resolveAccess(request: Request): Promise<AccessInfo> {
  if (process.env.ACCESS_DISABLED === "true") {
    return { ok: true, expiresAt: "", daysLeft: 999, mode: "full", services: [] };
  }

  const code = readHeader(request, "x-access-key", 64).replace(/\s+/g, "").toUpperCase();
  const device = readHeader(request, "x-device-id", 80);
  if (!code) {
    throw new AiError("أدخل مفتاح الاشتراك للمتابعة.", { code: "ACCESS_REQUIRED", status: 401 });
  }

  // دخول جوجل إلزامي، والمفتاح لازم يكون مربوطًا بنفس الحساب ونفس الجهاز.
  const googleAccount = await requireGoogleSession(request);
  await requireBoundKey(request, googleAccount);

  const data = await verifyKeyRpc(code, device, false);
  if (data?.ok) {
    return {
      ok: true,
      mode: "full",
      services: [],
      expiresAt: data.expires_at ?? "",
      daysLeft: typeof data.days_left === "number" ? data.days_left : 0,
    };
  }

  // المفتاح المنتهي قد يكون له باقة خدمتين مجانية فعّالة من استبدال النقاط.
  if (data?.reason === "expired") {
    try {
      const pass = await loadActivePass(code);
      if (pass) {
        return {
          ok: true,
          mode: "services",
          services: pass.services,
          expiresAt: pass.expiresAt,
          daysLeft: pass.daysLeft,
          keyId: pass.keyId,
        };
      }
    } catch (error) {
      console.error("[fahimni][access][pass]", error);
    }
  }

  const reason = data?.reason ?? "invalid";
  const known = MESSAGES[reason] ?? MESSAGES.invalid;
  throw new AiError(known.text, { code: `ACCESS_${reason.toUpperCase()}`, status: known.status });
}

/**
 * للطلبات التي تحتاج خدمة ذكاء اصطناعي: يتحقق من الاشتراك ثم يسمح لباقة الخدمتين
 * فقط إن كانت الخدمة المطلوبة ضمن الخدمتين المختارتين. يستهلك حدًّا عادلًا عند ai=true.
 */
export async function requireAccess(
  request: Request,
  options: { ai?: boolean; service?: PointServiceId; allowPass?: boolean } = {},
): Promise<AccessInfo> {
  const info = await resolveAccess(request);

  if (info.mode === "services") {
    const allowed = options.allowPass
      ? options.service === undefined || info.services.includes(options.service)
      : options.service !== undefined && info.services.includes(options.service);
    if (!allowed) {
      throw new AiError(SERVICE_NOT_INCLUDED, { code: "ACCESS_SERVICE_NOT_INCLUDED", status: 403 });
    }

    // الحد العادل: يُحسب فقط بعد التأكد أن الخدمة مشمولة في الباقة.
    if (options.ai && !request.headers.get("x-user-api-key")) {
      if (!info.keyId) throw new AiError(SERVICE_NOT_INCLUDED, { code: "ACCESS_SERVICE_NOT_INCLUDED", status: 403 });
      const usage = await sbRpc<{ ok?: boolean; used?: number; limit?: number }>("consume_pass_ai", {
        p_key_id: info.keyId,
        p_limit: POINTS_POLICY.passAiDailyLimit,
      });
      if (!usage?.ok) {
        throw new AiError(
          `وصلت الحد اليومي لاستخدام الذكاء الاصطناعي في باقتك المجانية (${POINTS_POLICY.passAiDailyLimit} طلبًا). جرّب غدًا أو اشترك.`,
          { code: "ACCESS_DAILY_LIMIT", status: 429 },
        );
      }
    }
  }

  return info;
}
