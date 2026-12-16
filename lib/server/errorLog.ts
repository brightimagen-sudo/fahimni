/**
 * سجل أخطاء خفيف على Supabase (جدول error_logs) يُستخدم في لوحة «صحة النظام».
 * الكتابة best-effort: أي فشل هنا لا يجوز أن يُفشل الطلب الأصلي.
 */

export interface ServerErrorInput {
  source: string;
  code?: string | null;
  message: string;
  status?: number;
  provider?: string | null;
  model?: string | null;
}

const throttle = new Map<string, number>();
const THROTTLE_MS = 30_000;

function clean(value: string | null | undefined, max = 800): string | null {
  if (!value) return null;
  return value.replace(/\s+/g, " ").trim().slice(0, max) || null;
}

export async function logServerError(input: ServerErrorInput): Promise<void> {
  try {
    const url = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
    if (!url || !key) return;

    // لا نُغرق الجدول بنفس الخطأ آلاف المرات (تكرار عبر نفس النسخة).
    const throttleKey = `${input.source}:${input.code ?? ""}`;
    const now = Date.now();
    if (now - (throttle.get(throttleKey) ?? 0) < THROTTLE_MS) return;
    throttle.set(throttleKey, now);
    if (throttle.size > 200) throttle.clear();

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      apikey: key,
      Prefer: "return=minimal",
    };
    if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;

    const response = await fetch(`${url}/rest/v1/error_logs`, {
      method: "POST",
      headers,
      cache: "no-store",
      body: JSON.stringify({
        source: clean(input.source, 60) ?? "server",
        code: clean(input.code, 80),
        message: clean(input.message, 700),
        status: Number.isFinite(input.status) ? input.status : null,
        provider: clean(input.provider, 40),
        model: clean(input.model, 120),
      }),
    });
    if (!response.ok) {
      // الجدول غير مثبت بعد؟ لا شيء نفعله هنا؛ نتجنب تسجيل خطأ جديد (حلقة).
      console.warn("[fahimni][error-log] insert failed", response.status);
    }
  } catch (error) {
    console.warn("[fahimni][error-log]", error instanceof Error ? error.message : error);
  }
}
