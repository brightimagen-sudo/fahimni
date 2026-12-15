import { NextResponse } from "next/server";
import { requireAdmin, sb } from "@/lib/server/admin";
import { handleRouteError, jsonError } from "@/lib/server/api";
import { storage } from "@/lib/server/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXT = ["pdf", "png", "jpg", "jpeg", "webp", "bmp", "docx", "pptx", "txt", "md", "csv"];
const UUID = /^[0-9a-f-]{36}$/i;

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
    const id = t(b.id);

    if (b.action === "sign") {
      const ext = EXT.includes(t(b.ext).toLowerCase()) ? t(b.ext).toLowerCase() : "pdf";
      const path = `${crypto.randomUUID()}.${ext}`;
      const { base, data } = await storage(`object/upload/sign/materials/${path}`, {});
      return NextResponse.json({ path, url: base + data.url });
    }
    if (b.action === "add") {
      const row = { title: t(b.title), university: t(b.university), college: t(b.college), course: t(b.course), file_path: t(b.path) };
      if (Object.values(row).some((v) => !v)) return jsonError("عبّئ كل الحقول.", 400, "BAD_REQUEST");
      await sb("materials", { method: "POST", body: row });
      return NextResponse.json({ ok: true });
    }
    // معاينة الملف (للمراجعة قبل الموافقة)
    if (b.action === "view" && UUID.test(id)) {
      const rows = await sb<{ file_path: string }[]>(`materials?id=eq.${id}&select=file_path`);
      if (!rows?.[0]) return jsonError("غير موجود.", 404, "NOT_FOUND");
      const { base, data } = await storage(`object/sign/materials/${rows[0].file_path}`, { expiresIn: 600 });
      return NextResponse.json({ url: base + data.signedURL });
    }
    // تعديل البيانات (يُستخدم أيضًا عند الموافقة لتصحيح العنوان/المادة)
    if ((b.action === "update" || b.action === "approve") && UUID.test(id)) {
      const patch: Record<string, string> = {};
      for (const key of ["title", "university", "college", "course"] as const) {
        if (key in b) {
          const value = t(b[key]);
          if (!value) return jsonError("لا يمكن ترك حقل فارغ.", 400, "BAD_REQUEST");
          patch[key] = value;
        }
      }
      if (b.action === "approve") patch.status = "approved";
      if (!Object.keys(patch).length) return jsonError("لا يوجد ما يُحدَّث.", 400, "BAD_REQUEST");
      await sb(`materials?id=eq.${id}`, { method: "PATCH", body: patch });
      return NextResponse.json({ ok: true });
    }
    if (b.action === "reject" && UUID.test(id)) {
      await sb(`materials?id=eq.${id}`, { method: "PATCH", body: { status: "rejected", reject_reason: t(b.reason) || null } });
      return NextResponse.json({ ok: true });
    }
    if (b.action === "delete" && UUID.test(id)) {
      const rows = await sb<{ file_path: string }[]>(`materials?id=eq.${id}&select=file_path`);
      if (rows?.[0]) await storage("object/materials", { prefixes: [rows[0].file_path] }, "DELETE");
      await sb(`materials?id=eq.${id}`, { method: "DELETE" });
      return NextResponse.json({ ok: true });
    }
    return jsonError("إجراء غير معروف.", 400, "BAD_REQUEST");
  } catch (e) { return handleRouteError(e, "books-action"); }
}
