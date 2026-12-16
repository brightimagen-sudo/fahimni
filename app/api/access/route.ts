import { NextResponse } from "next/server";
import { resolveAccess } from "@/lib/server/access";
import { handleRouteError } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** يتحقق من المفتاح ويعيد الأيام المتبقية ونوع الصلاحية (اشتراك كامل أو باقة خدمتين). */
export async function POST(request: Request) {
  try {
    const info = await resolveAccess(request);
    return NextResponse.json(
      {
        ok: true,
        expiresAt: info.expiresAt,
        daysLeft: info.daysLeft,
        mode: info.mode,
        services: info.services,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleRouteError(error, "access");
  }
}
