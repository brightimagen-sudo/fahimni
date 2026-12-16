import { NextResponse } from "next/server";
import { sbRpc } from "@/lib/server/admin";
import { makeDiscountCode, requirePointsAccount } from "@/lib/server/points";
import { getRequestSize, handleRouteError, jsonError, readJsonObject } from "@/lib/server/api";
import { normalizePointServices, POINTS_POLICY } from "@/lib/points";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REWARD_ERRORS: Record<string, string> = {
  INSUFFICIENT_POINTS: "نقاطك ما بتكفي لهذا الاستبدال. كمّل ملفات مؤهلة أولًا.",
  KEY_INACTIVE: "هذا المفتاح موقوف. تواصل مع إدارة الموقع.",
  NEED_TWO_SERVICES: "اختر خدمتين مختلفتين من خدمات المنصة.",
  INVALID_SERVICES: "خدمة غير معروفة. اختر خدمتين من القائمة.",
  INVALID_REWARD: "نوع الاستبدال غير معروف.",
};

interface RedeemRpcResult {
  ok?: boolean;
  code?: string;
  balance?: number;
}

/** استبدال النقاط: خدمات مجانية (50)، خصم 50% (200)، أو شهر مجاني كامل (500). */
export async function POST(request: Request) {
  try {
    const account = await requirePointsAccount(request);
    if (getRequestSize(request) > 10_000) {
      return jsonError("طلب كبير جدًا.", 413, "PAYLOAD_TOO_LARGE");
    }
    const body = await readJsonObject(request);
    if (!body) return jsonError("طلب غير صالح.", 400, "INVALID_JSON");

    const reward = body.reward;
    if (reward !== "services2" && reward !== "discount50" && reward !== "month_free") {
      return jsonError("نوع الاستبدال غير معروف.", 400, "INVALID_REWARD");
    }

    let services: string[] | null = null;
    if (reward === "services2") {
      services = normalizePointServices(body.services);
      if (services.length !== POINTS_POLICY.servicesCount) {
        return jsonError("اختر خدمتين مختلفتين من خدمات المنصة.", 400, "NEED_TWO_SERVICES");
      }
    }

    let result: RedeemRpcResult | null = null;
    const attempts = reward === "discount50" ? 3 : 1;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const code = reward === "discount50" ? makeDiscountCode() : null;
      try {
        result = await sbRpc<RedeemRpcResult>("redeem_fahimni_points", {
          p_key_id: account.id,
          p_reward: reward,
          p_services: services,
          p_code: code,
        });
        break;
      } catch (error) {
        if (attempt < attempts - 1) continue; // نادر: تصادم كود الخصم
        throw error;
      }
    }

    if (!result) return jsonError("تعذّر الاستبدال.", 502, "REDEEM_FAILED");
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: REWARD_ERRORS[result.code ?? ""] ?? "تعذّر الاستبدال.", code: result.code },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleRouteError(error, "points-redeem");
  }
}
