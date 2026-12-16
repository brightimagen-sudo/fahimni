import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { requireAccess } from "@/lib/server/access";
import { handleRouteError, jsonError } from "@/lib/server/api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,80}$/i;

/** محتوى الكتاب لا يُرسل إلا لمشترك مفتاحه صالح. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAccess(request);
    const { id } = await context.params;
    if (!ID_PATTERN.test(id)) return jsonError("كتاب غير موجود.", 404, "NOT_FOUND");

    const file = path.join(process.cwd(), "content", "library", "books", `${id}.json`);
    let raw: string;
    try {
      raw = await fs.readFile(file, "utf8");
    } catch {
      return jsonError("كتاب غير موجود.", 404, "NOT_FOUND");
    }
    try {
      if (JSON.parse(raw)?.meta?.hidden === true) {
        return jsonError("كتاب غير موجود.", 404, "NOT_FOUND");
      }
    } catch {
      // ملف تالف؟ يُترك للفهرس ليتجاهله.
    }
    return new NextResponse(raw, {
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return handleRouteError(error, "book");
  }
}
