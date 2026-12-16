/**
 * تذكيرات واتساب التلقائية عبر WhatsApp Cloud API (Meta):
 *  - ترحيب فور إنشاء مفتاح جديد (إن وُجد هاتف وقالب).
 *  - تنبيه قبل الانتهاء (3 أيام ثم يوم واحد) عبر مهمة مجدولة تنادي /api/cron/reminders.
 *
 * كل الإرسال اختياري ويعتمد متغيرات البيئة؛ إن لم تُضبط يعرض الأدمن «غير مهيأ» ولا ينهار شيء.
 * يُسجَّل كل إرسال في reminder_log لمنع التكرار.
 */
import { sb } from "./admin";

const DAY_MS = 86_400_000;

export type ReminderKind = "expiry_3d" | "expiry_1d" | "welcome";

export interface ReminderKeyRow {
  id: string;
  code: string;
  student_name: string;
  phone?: string | null;
  expires_at: string;
  created_at?: string | null;
}

export interface ReminderConfig {
  configured: boolean;
  expiryTemplate: boolean;
  welcomeTemplate: boolean;
  language: string;
  siteUrl: string;
  expiryTemplateName: string;
  welcomeTemplateName: string;
  missing: string[];
}

export interface ReminderRunResult {
  ok: boolean;
  configured: boolean;
  error?: string;
  considered: number;
  sent: number;
  skipped: number;
  failed: number;
  failures: Array<{ name: string; message: string }>;
}

function env(name: string): string {
  return (process.env[name] ?? "").trim();
}

export function reminderSiteUrl(): string {
  return env("NEXT_PUBLIC_SITE_URL") || env("URL") || env("DEPLOY_PRIME_URL") || "https://fahimi-new.netlify.app";
}

export function getReminderConfig(): ReminderConfig {
  const token = env("WHATSAPP_TOKEN");
  const phoneId = env("WHATSAPP_PHONE_NUMBER_ID");
  const expiryTemplateName = env("WHATSAPP_TEMPLATE_EXPIRY");
  const welcomeTemplateName = env("WHATSAPP_TEMPLATE_WELCOME");
  const missing: string[] = [];
  if (!token) missing.push("WHATSAPP_TOKEN");
  if (!phoneId) missing.push("WHATSAPP_PHONE_NUMBER_ID");
  if (!expiryTemplateName) missing.push("WHATSAPP_TEMPLATE_EXPIRY");
  if (!welcomeTemplateName) missing.push("WHATSAPP_TEMPLATE_WELCOME");
  return {
    configured: Boolean(token && phoneId),
    expiryTemplate: Boolean(expiryTemplateName),
    welcomeTemplate: Boolean(welcomeTemplateName),
    language: env("WHATSAPP_TEMPLATE_LANG") || "ar",
    siteUrl: reminderSiteUrl(),
    expiryTemplateName,
    welcomeTemplateName,
    missing,
  };
}

/** يحوّل رقم الهاتف المحلي الأردني (07xxxxxxxx) إلى صيغة واتساب الدولية (9627xxxxxxxx). */
export function normalizeWhatsAppPhone(raw?: string | null): string {
  let digits = (raw ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = `962${digits.slice(1)}`;
  else if (/^7\d{8}$/.test(digits)) digits = `962${digits}`;
  return digits;
}

export function daysLeftUntil(iso: string, now = Date.now()): number {
  return Math.ceil((Date.parse(iso) - now) / DAY_MS);
}

function arabicDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("ar-JO", {
      timeZone: "Asia/Amman",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

interface SendResult {
  ok: boolean;
  error?: string;
}

/** إرسال قالب واتساب معتمد (body parameters فقط). */
export async function sendWhatsAppTemplate(
  to: string,
  templateName: string,
  params: string[],
): Promise<SendResult> {
  const token = env("WHATSAPP_TOKEN");
  const phoneId = env("WHATSAPP_PHONE_NUMBER_ID");
  if (!token || !phoneId) return { ok: false, error: "WHATSAPP_NOT_CONFIGURED" };

  const version = env("WHATSAPP_API_VERSION") || "v21.0";
  const url = `https://graph.facebook.com/${version}/${phoneId}/messages`;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "template",
        template: {
          name: templateName,
          language: { code: getReminderConfig().language },
          components: [
            {
              type: "body",
              parameters: params.map((text) => ({ type: "text", text })),
            },
          ],
        },
      }),
    });
    if (!response.ok) {
      let detail = "";
      try {
        const data = (await response.json()) as { error?: { message?: string } };
        detail = data.error?.message ?? "";
      } catch {
        detail = (await response.text().catch(() => "")).slice(0, 200);
      }
      return { ok: false, error: `WhatsApp ${response.status}: ${detail || "error"}`.slice(0, 300) };
    }
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message.slice(0, 300) : "WhatsApp request failed",
    };
  }
}

/** يتحقق أن جدول reminder_log موجود قبل أي إرسال (حتى لا نرسل مرارًا بلا تسجيل). */
export async function reminderLogReady(): Promise<boolean> {
  try {
    await sb("reminder_log?select=id&limit=1");
    return true;
  } catch {
    return false;
  }
}

async function alreadySent(keyId: string, kind: ReminderKind, anchor: string): Promise<boolean> {
  const rows = await sb<Array<{ id: string }>>(
    `reminder_log?select=id&key_id=eq.${keyId}&kind=eq.${kind}&anchor=eq.${encodeURIComponent(anchor)}&limit=1`,
  );
  return Array.isArray(rows) && rows.length > 0;
}

async function insertReminderLog(keyId: string, kind: ReminderKind, anchor: string): Promise<void> {
  await sb("reminder_log", {
    method: "POST",
    prefer: "return=minimal",
    body: { key_id: keyId, kind, channel: "whatsapp", anchor, status: "sent" },
  });
}

/**
 * يُرسل تذكير الترحيب بعد إنشاء مفتاح. لا يرمي أخطاءً أبدًا (فشل الواتساب لا يُفشل الإنشاء).
 */
export async function sendWelcomeReminder(
  key: ReminderKeyRow,
  daysPurchased: number,
): Promise<{ sent: boolean; error?: string }> {
  try {
    const config = getReminderConfig();
    if (!config.configured || !config.welcomeTemplate) return { sent: false, error: "not-configured" };
    const phone = normalizeWhatsAppPhone(key.phone);
    if (!phone) return { sent: false, error: "no-phone" };
    if (!(await reminderLogReady())) return { sent: false, error: "reminder_log-missing" };
    const anchor = key.created_at || new Date().toISOString();
    if (await alreadySent(key.id, "welcome", anchor)) return { sent: false, error: "already-sent" };

    const result = await sendWhatsAppTemplate(phone, config.welcomeTemplateName, [
      key.student_name || "الطالب",
      key.code,
      String(daysPurchased),
      config.siteUrl,
    ]);
    if (!result.ok) return { sent: false, error: result.error };
    await insertReminderLog(key.id, "welcome", anchor);
    return { sent: true };
  } catch (error) {
    return { sent: false, error: error instanceof Error ? error.message : "welcome-failed" };
  }
}

/** تمريرة التذكيرات المستحقة (تنتهي خلال 1–3 أيام). */
export async function runDueReminders(now = new Date()): Promise<ReminderRunResult> {
  const config = getReminderConfig();
  const empty: ReminderRunResult = {
    ok: false,
    configured: config.configured,
    considered: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    failures: [],
  };
  if (!config.configured || !config.expiryTemplate) {
    return { ...empty, error: "WHATSAPP_NOT_CONFIGURED" };
  }
  if (!(await reminderLogReady())) {
    return { ...empty, error: "REMINDER_LOG_MISSING" };
  }

  let keys: ReminderKeyRow[] = [];
  try {
    const nowIso = encodeURIComponent(now.toISOString());
    const untilIso = encodeURIComponent(new Date(now.getTime() + 3 * DAY_MS).toISOString());
    keys =
      (await sb<ReminderKeyRow[]>(
        `access_keys?select=id,code,student_name,phone,expires_at,created_at&is_active=eq.true&expires_at=gt.${nowIso}&expires_at=lte.${untilIso}&order=expires_at.asc&limit=500`,
      )) ?? [];
  } catch {
    return { ...empty, error: "DB_ERROR" };
  }

  const result: ReminderRunResult = { ...empty, ok: true, considered: keys.length };

  for (const key of keys) {
    const phone = normalizeWhatsAppPhone(key.phone);
    if (!phone) {
      result.skipped += 1;
      continue;
    }
    const left = daysLeftUntil(key.expires_at, now.getTime());
    if (left < 1) {
      result.skipped += 1;
      continue;
    }
    const kind: ReminderKind = left <= 1 ? "expiry_1d" : "expiry_3d";
    try {
      if (await alreadySent(key.id, kind, key.expires_at)) {
        result.skipped += 1;
        continue;
      }
      const sent = await sendWhatsAppTemplate(phone, config.expiryTemplateName, [
        key.student_name || "الطالب",
        String(left),
        arabicDate(key.expires_at),
        config.siteUrl,
      ]);
      if (!sent.ok) {
        result.failed += 1;
        result.failures.push({ name: key.student_name, message: sent.error ?? "send-failed" });
        continue;
      }
      try {
        await insertReminderLog(key.id, kind, key.expires_at);
        result.sent += 1;
      } catch {
        result.failed += 1;
        result.failures.push({ name: key.student_name, message: "أُرسلت الرسالة لكن فشل تسجيلها" });
      }
    } catch (error) {
      result.failed += 1;
      result.failures.push({
        name: key.student_name,
        message: error instanceof Error ? error.message.slice(0, 200) : "error",
      });
    }
  }

  return result;
}
