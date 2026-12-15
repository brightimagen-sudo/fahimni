import { NextResponse } from "next/server";
import { requireAccess } from "@/lib/server/access";
import { sb } from "@/lib/server/admin";
import { handleRouteError, jsonError } from "@/lib/server/api";
import { storage } from "@/lib/server/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = { id: string; title: string; university: string; college: string; course: string; file_path: string; created_at?: string };

const extOf = (path: string) => path.split(".").pop()?.toLowerCase() ?? "pdf";

export async function GET(request: Request) {
  try {
    await requireAccess(request);
    const id = new URL(request.url).searchParams.get("id");
    if (!id) {
      const select = "id,title,university,college,course,file_path,created_at";
      let rows: Row[];
      try {
        // الكتب المعتمدة فقط (يتطلب تشغيل supabase_upgrade_v2.sql)
        rows = (await sb<Row[]>(`materials?status=eq.approved&select=${select}&order=course,title`)) ?? [];
      } catch {
        rows = (await sb<Row[]>(`materials?select=id,title,university,college,course,file_path&order=course,title`)) ?? [];
      }
      return NextResponse.json({
        books: rows.map(({ file_path, ...rest }) => ({ ...rest, ext: extOf(file_path) })),
      });
    }
    if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError("غير موجود.", 404, "NOT_FOUND");
    const one = `materials?id=eq.${id}&select=file_path,title`;
    const rows = await sb<{ file_path: string; title: string }[]>(`${one}&status=eq.approved`).catch(() => sb<{ file_path: string; title: string }[]>(one));
    if (!rows?.[0]) return jsonError("غير موجود.", 404, "NOT_FOUND");
    const { base, data } = await storage(`object/sign/materials/${rows[0].file_path}`, { expiresIn: 600 });
    return NextResponse.json({ url: base + data.signedURL, name: `${rows[0].title}.${extOf(rows[0].file_path)}` });
  } catch (e) {
    return handleRouteError(e, "materials");
  }
}
