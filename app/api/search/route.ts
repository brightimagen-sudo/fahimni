import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireAccess } from "@/lib/server/access";
import { handleRouteError, jsonError } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** فهرس البحث داخل الكتب (يحوي مقتطفات من المحتوى) للمشتركين فقط. */
export async function GET(request: Request) {
  try {
    await requireAccess(request);
    const file = path.join(process.cwd(), "content", "library", "search.json");
    let raw: string;
    try {
      raw = await fs.readFile(file, "utf8");
    } catch {
      return jsonError("فهرس البحث غير متوفر.", 404, "NOT_FOUND");
    }
    return new NextResponse(raw, {
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return handleRouteError(error, "search");
  }
}
