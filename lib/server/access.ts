import { AiError } from "./ai";

/**
 * التحقق من مفتاح الاشتراك عبر Supabase (دالة verify_access_key).
 * يعمل على الخادم فقط، ويستخدم SUPABASE_SERVICE_ROLE_KEY الذي لا يصل للمتصفح أبدًا.
 */
export interface AccessInfo {
  ok: true;
  expiresAt: string;
  daysLeft: number;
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

function readHeader(request: Request, name: string, max: number): string {
  return (request.headers.get(name) ?? "").trim().slice(0, max);
}

export async function requireAccess(
  request: Request,
  options: { ai?: boolean } = {},
): Promise<AccessInfo> {
  if (process.env.ACCESS_DISABLED === "true") {
    return { ok: true, expiresAt: "", daysLeft: 999 };
  }

  const url = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!url || !serviceKey) {
    throw new AiError("نظام الاشتراك غير مضبوط على الخادم بعد.", {
      code: "ACCESS_NOT_CONFIGURED",
      status: 503,
    });
  }

  const code = readHeader(request, "x-access-key", 64);
  const device = readHeader(request, "x-device-id", 80);
  if (!code) {
    throw new AiError("أدخل مفتاح الاشتراك للمتابعة.", { code: "ACCESS_REQUIRED", status: 401 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let data: RpcResult;
  try {
    const response = await fetch(`${url}/rest/v1/rpc/verify_access_key`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        // المفاتيح القديمة (eyJ...) تحتاج Authorization؛ المفاتيح الجديدة (sb_secret_...) لا تحتاجه
        ...(serviceKey.startsWith("eyJ") ? { Authorization: `Bearer ${serviceKey}` } : {}),
      },
      body: JSON.stringify({ p_code: code, p_device: device, p_count_ai: Boolean(options.ai) }),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`supabase ${response.status}`);
    data = (await response.json()) as RpcResult;
  } catch (error) {
    console.error("[fahimni][access]", error);
    throw new AiError("تعذّر التحقق من الاشتراك الآن. أعد المحاولة بعد قليل.", {
      code: "ACCESS_CHECK_FAILED",
      status: 503,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!data?.ok) {
    const reason = data?.reason ?? "invalid";
    const known = MESSAGES[reason] ?? MESSAGES.invalid;
    throw new AiError(known.text, { code: `ACCESS_${reason.toUpperCase()}`, status: known.status });
  }

  return {
    ok: true,
    expiresAt: data.expires_at ?? "",
    daysLeft: typeof data.days_left === "number" ? data.days_left : 0,
  };
}
