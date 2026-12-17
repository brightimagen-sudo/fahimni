import { randomInt } from "node:crypto";
import { sb } from "./admin";
import { AiError } from "./ai";
import { requireBoundKey, requireGoogleSession } from "./googleAuth";
import {
  normalizePointServices,
  POINTS_POLICY,
  type PointReward,
  type PointsFileEntry,
  type PointsRedemptionEntry,
  type PointsSummary,
} from "@/lib/points";

/** أدوات الخادم لنظام «نقاط فَهِّمني». */

export interface KeyAccount {
  id: string;
  code: string;
  studentName: string;
  expiresAt: string;
  isActive: boolean;
}

export function normalizeKeyCode(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase();
}

export async function getKeyAccountByCode(rawCode: string): Promise<KeyAccount | null> {
  const code = normalizeKeyCode(rawCode);
  if (!/^[A-Z0-9-]{6,64}$/.test(code)) return null;
  const rows = await sb<
    Array<{ id: string; code: string; student_name: string | null; expires_at: string | null; is_active: boolean | null }>
  >(
    `access_keys?code=eq.${encodeURIComponent(code)}&select=id,code,student_name,expires_at,is_active&limit=1`,
  );
  const row = rows?.[0];
  if (!row) return null;
  return {
    id: row.id,
    code: row.code,
    studentName: row.student_name ?? "",
    expiresAt: row.expires_at ?? "",
    isActive: row.is_active === true,
  };
}

/**
 * يحقق مفتاح الطالب من قاعدة البيانات دون اشتراط أن يكون الاشتراك ساريًا.
 * يُستخدم لمحفظة النقاط والاستبدال: الطالب المنتهي اشتراكه لازمه يشوف نقاطه ويستبدلها.
 */
export async function requirePointsAccount(request: Request): Promise<KeyAccount> {
  const raw = request.headers.get("x-access-key") ?? "";
  const account = await getKeyAccountByCode(raw);
  if (!account) {
    throw new AiError("مفتاح الاشتراك غير صحيح. تأكد من نسخه كاملًا.", { code: "ACCESS_INVALID", status: 401 });
  }
  if (!account.isActive) {
    throw new AiError("هذا المفتاح موقوف. تواصل مع إدارة الموقع.", { code: "ACCESS_DISABLED", status: 401 });
  }
  // حتى محفظة النقاط لا تُفتح إلا بحساب جوجل مربوط بنفس المفتاح والجهاز.
  const googleAccount = await requireGoogleSession(request);
  await requireBoundKey(request, googleAccount);
  return account;
}

/** بداية اليوم الحالي بتوقيت عمّان بصيغة ISO (الأردن UTC+3). */
export function ammanTodayStartIso(now = new Date()): string {
  const day = now.toLocaleDateString("en-CA", { timeZone: "Asia/Amman" });
  return new Date(`${day}T00:00:00+03:00`).toISOString();
}

interface EarningRow {
  id: string;
  file_hash: string;
  file_name: string;
  points: number;
  quiz_correct: number;
  quiz_total: number;
  study_seconds: number;
  created_at: string;
}

interface RedemptionRow {
  id: string;
  reward: string;
  cost: number;
  services: string[] | null;
  code: string | null;
  expires_at: string | null;
  created_at: string;
}

export async function getPointsSummary(account: KeyAccount): Promise<PointsSummary> {
  const [earningRows, redemptionRows] = await Promise.all([
    sb<EarningRow[]>(
      `point_earnings?key_id=eq.${account.id}&select=id,file_hash,file_name,points,quiz_correct,quiz_total,study_seconds,created_at&order=created_at.desc&limit=500`,
    ),
    sb<RedemptionRow[]>(
      `point_redemptions?key_id=eq.${account.id}&select=id,reward,cost,services,code,expires_at,created_at&order=created_at.desc&limit=200`,
    ),
  ]);

  const earnings = earningRows ?? [];
  const redemptionData = redemptionRows ?? [];
  const now = Date.now();
  const todayStart = Date.parse(ammanTodayStartIso());

  let lifetimeEarned = 0;
  let earnedToday = 0;
  const files: PointsFileEntry[] = earnings.map((row) => {
    lifetimeEarned += row.points;
    if (Date.parse(row.created_at) >= todayStart) earnedToday += row.points;
    return {
      fileHash: row.file_hash,
      fileName: row.file_name,
      points: row.points,
      earnedAt: row.created_at,
      quizCorrect: row.quiz_correct,
      quizTotal: row.quiz_total,
    };
  });

  let spent = 0;
  let activePassServices: ReturnType<typeof normalizePointServices> = [];
  let activePassExpiresAt = "";
  const redemptions: PointsRedemptionEntry[] = redemptionData.map((row) => {
    spent += row.cost;
    const reward: PointReward =
      row.reward === "discount50" || row.reward === "month_free" ? row.reward : "services2";
    const services = reward === "services2" ? normalizePointServices(row.services) : null;
    if (reward === "services2" && row.expires_at && Date.parse(row.expires_at) > now) {
      for (const service of services ?? []) {
        if (!activePassServices.includes(service)) activePassServices = [...activePassServices, service];
      }
      if (!activePassExpiresAt || Date.parse(row.expires_at) > Date.parse(activePassExpiresAt)) {
        activePassExpiresAt = row.expires_at;
      }
    }
    return {
      id: row.id,
      reward,
      cost: row.cost,
      services,
      code: row.code,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
    };
  });

  return {
    ok: true,
    balance: lifetimeEarned - spent,
    lifetimeEarned,
    earnedToday,
    dailyCap: POINTS_POLICY.dailyCap,
    files,
    redemptions,
    activePass:
      activePassServices.length > 0 && activePassExpiresAt
        ? { services: activePassServices, expiresAt: activePassExpiresAt }
        : null,
  };
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** كود خصم 50%: FHM50-XXXX-XXXX. */
export function makeDiscountCode(): string {
  let out = "FHM50";
  for (let i = 0; i < 8; i += 1) {
    if (i === 0 || i === 4) out += "-";
    out += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return out;
}
