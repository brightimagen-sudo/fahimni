import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { generateKeyCode, sb } from "@/lib/server/admin";
import { AiError } from "@/lib/server/ai";
import { handleRouteError, jsonError } from "@/lib/server/api";
import { hashDeviceId, requireGoogleSession } from "@/lib/server/googleAuth";
import { TRIAL_POLICY } from "@/lib/trial";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** تجربة مجانية محدودة: 24 ساعة + حد طلبات + جهاز واحد + تجربة واحدة لكل جهاز. */

function sha(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function clientIp(request: Request): string {
  const header = request.headers;
  const netlifyIp = header.get("x-nf-client-connection-ip");
  if (netlifyIp && netlifyIp.trim()) return netlifyIp.trim();
  return (header.get("x-forwarded-for") ?? "").split(",")[0].trim();
}

interface ClaimRow {
  id: string;
  expires_at: string;
}

const ALREADY_USED = {
  error:
    "استخدمت تجربتك المجانية على هذا الجهاز أو بحساب جوجل هذا من قبل. للاستمرار اشترك في فَهِّمني عبر واتساب.",
  code: "TRIAL_ALREADY_USED",
};

export async function POST(request: Request) {
  try {
    const googleAccount = await requireGoogleSession(request);
    const deviceId = (request.headers.get("x-device-id") ?? "").trim();
    if (deviceId.length < 8 || deviceId.length > 80) {
      return jsonError(
        "تعذّر التعرف على جهازك. أعد تحميل الصفحة ثم حاول مرة أخرى.",
        400,
        "TRIAL_DEVICE_REQUIRED",
      );
    }

    // نخزّن الهاش فقط، ولا نحفظ معرّف الجهاز الخام في قاعدة البيانات.
    const deviceHash = sha(`fahimni-trial-device:${deviceId}`).slice(0, 40);

    // تجربة واحدة لكل حساب جوجل (أقوى من جهاز واحد فقط)، بالإضافة لقيد الجهاز.
    const accountExisting = await sb<ClaimRow[]>(
      `trial_claims?select=id,expires_at&google_account_id=eq.${googleAccount.id}&limit=1`,
    );
    if (accountExisting && accountExisting.length > 0) {
      return NextResponse.json(
        { ...ALREADY_USED, expiresAt: accountExisting[0].expires_at },
        { status: 409 },
      );
    }
    const existing = await sb<ClaimRow[]>(
      `trial_claims?select=id,expires_at&device_hash=eq.${deviceHash}&limit=1`,
    );
    if (existing && existing.length > 0) {
      return NextResponse.json(
        { ...ALREADY_USED, expiresAt: existing[0].expires_at },
        { status: 409 },
      );
    }

    const ip = clientIp(request);
    const ipHash = ip ? sha(`fahimni-trial-ip:${ip}`).slice(0, 40) : null;
    if (ipHash) {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const recent =
        (await sb<Array<{ id: string }>>(
          `trial_claims?select=id&ip_hash=eq.${ipHash}&created_at=gte.${encodeURIComponent(since)}&limit=100`,
        )) ?? [];
      if (recent.length >= TRIAL_POLICY.maxPerIpPerDay) {
        return jsonError(
          "استهلكت شبكتك الحد اليومي لبدء التجارب المجانية. جرّب غدًا أو اشترك مباشرة عبر واتساب.",
          429,
          "TRIAL_IP_LIMIT",
        );
      }
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + TRIAL_POLICY.hours * 60 * 60 * 1000).toISOString();

    // نحجز التجربة أولًا (قيد فريد على device_hash يمنع طلبين متزامنين).
    let claimId = "";
    try {
      const rows = await sb<Array<{ id: string }>>("trial_claims", {
        method: "POST",
        prefer: "return=representation",
        body: { device_hash: deviceHash, ip_hash: ipHash, google_account_id: googleAccount.id, expires_at: expiresAt },
      });
      claimId = rows?.[0]?.id ?? "";
      if (!claimId) throw new Error("trial claim was not created");
    } catch (error) {
      if (error instanceof AiError && error.code === "DB_CONFLICT") {
        return NextResponse.json(ALREADY_USED, { status: 409 });
      }
      throw error;
    }

    // ننشئ مفتاح دخول عاديًا مؤقتًا: يستفيد من كل حمايات الاشتراك والحد اليومي الموجودة.
    let created: { id?: string; code?: string } | null = null;
    let createError: unknown = null;
    for (let attempt = 0; attempt < 5 && !created; attempt += 1) {
      try {
        const rows = await sb<Array<{ id?: string; code?: string }>>("access_keys", {
          method: "POST",
          prefer: "return=representation",
          body: {
            code: generateKeyCode(),
            student_name: "تجربة مجانية",
            phone: null,
            note: "تجربة مجانية تلقائية · 24 ساعة",
            expires_at: expiresAt,
            max_devices: 1,
            daily_ai_limit: TRIAL_POLICY.aiLimit,
          },
        });
        created = rows?.[0] ?? null;
      } catch (error) {
        createError = error;
        if (!(error instanceof AiError && error.code === "DB_CONFLICT")) break;
      }
    }

    if (!created?.code) {
      // لم يكتمل إنشاء المفتاح: نُحرّر الحجز حتى يستطيع الطالب المحاولة لاحقًا.
      await sb(`trial_claims?id=eq.${claimId}`, { method: "DELETE" }).catch(() => {});
      throw createError ?? new Error("trial key was not created");
    }

    if (created.id) {
      // نربط مفتاح التجربة بحساب جوجل والجهاز فورًا.
      try {
        await sb("key_google_bindings", {
          method: "POST",
          prefer: "return=representation",
          body: {
            key_id: created.id,
            google_account_id: googleAccount.id,
            device_hash: hashDeviceId(deviceId),
            last_used_at: new Date().toISOString(),
          },
        });
      } catch (error) {
        await sb(`trial_claims?id=eq.${claimId}`, { method: "DELETE" }).catch(() => {});
        await sb(`access_keys?id=eq.${created.id}`, { method: "DELETE" }).catch(() => {});
        throw error;
      }
      await sb(`trial_claims?id=eq.${claimId}`, {
        method: "PATCH",
        body: { access_key_id: created.id },
      }).catch(() => {});
    }

    return NextResponse.json(
      {
        ok: true,
        code: created.code,
        expiresAt,
        daysLeft: 1,
        aiLimit: TRIAL_POLICY.aiLimit,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleRouteError(error, "trial-start");
  }
}
