import { NextResponse } from "next/server";
import { requireAccess } from "@/lib/server/access";
import { sb } from "@/lib/server/admin";
import { handleRouteError, jsonError } from "@/lib/server/api";
import { storage } from "@/lib/server/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAccess(request);
    const id = new URL(request.url).searchParams.get("id");
    if (!id) return NextResponse.json({ books: await sb("materials?select=id,title,university,college,course&order=course,title") });
    if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError("غير موجود.", 404, "NOT_FOUND");
    const rows = await sb<{ file_path: string }[]>(`materials?id=eq.${id}&select=file_path`);
    if (!rows?.[0]) return jsonError("غير موجود.", 404, "NOT_FOUND");
    const { base, data } = await storage(`object/sign/materials/${rows[0].file_path}`, { expiresIn: 600 });
    return NextResponse.json({ url: base + data.signedURL });
  } catch (e) { return handleRouteError(e, "materials"); }
}
