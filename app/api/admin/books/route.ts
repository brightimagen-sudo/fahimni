import { NextResponse } from "next/server";
import { requireAdmin, sb } from "@/lib/server/admin";
import { handleRouteError, jsonError } from "@/lib/server/api";
import { storage } from "@/lib/server/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    requireAdmin(request);
    return NextResponse.json({ books: await sb("materials?select=*&order=created_at.desc") });
  } catch (e) { return handleRouteError(e, "books-list"); }
}

export async function POST(request: Request) {
  try {
    requireAdmin(request);
    const b = await request.json();
    const t = (v: unknown) => String(v ?? "").trim().slice(0, 200);
    if (b.action === "sign") {
      const path = `${crypto.randomUUID()}.pdf`;
      const { base, data } = await storage(`object/upload/sign/materials/${path}`, {});
      return NextResponse.json({ path, url: base + data.url });
    }
    if (b.action === "add") {
      const row = { title: t(b.title), university: t(b.university), college: t(b.college), course: t(b.course), file_path: t(b.path) };
      if (Object.values(row).some((v) => !v)) return jsonError("عبّئ كل الحقول.", 400, "BAD_REQUEST");
      await sb("materials", { method: "POST", body: row });
      return NextResponse.json({ ok: true });
    }
    if (b.action === "delete" && /^[0-9a-f-]{36}$/i.test(t(b.id))) {
      const rows = await sb<{ file_path: string }[]>(`materials?id=eq.${b.id}&select=file_path`);
      if (rows?.[0]) await storage("object/materials", { prefixes: [rows[0].file_path] }, "DELETE");
      await sb(`materials?id=eq.${b.id}`, { method: "DELETE" });
      return NextResponse.json({ ok: true });
    }
    return jsonError("إجراء غير معروف.", 400, "BAD_REQUEST");
  } catch (e) { return handleRouteError(e, "books-action"); }
}
