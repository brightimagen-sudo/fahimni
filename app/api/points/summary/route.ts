import { NextResponse } from "next/server";
import { getPointsSummary, requirePointsAccount } from "@/lib/server/points";
import { handleRouteError } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** يعيد رصيد «نقاط فَهِّمني» والملفات المحمية والاستبدالات. يعمل حتى لو انتهى الاشتراك. */
export async function GET(request: Request) {
  try {
    const account = await requirePointsAccount(request);
    const summary = await getPointsSummary(account);
    return NextResponse.json(summary, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleRouteError(error, "points-summary");
  }
}
