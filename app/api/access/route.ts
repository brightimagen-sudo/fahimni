import { NextResponse } from "next/server";
import { requireAccess } from "@/lib/server/access";
import { handleRouteError } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** يتحقق من المفتاح ويعيد الأيام المتبقية. */
export async function POST(request: Request) {
  try {
    const info = await requireAccess(request);
    return NextResponse.json(
      { ok: true, expiresAt: info.expiresAt, daysLeft: info.daysLeft },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleRouteError(error, "access");
  }
}
