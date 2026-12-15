import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { requireAccess } from "@/lib/server/access";
import { sb } from "@/lib/server/admin";
import { handleRouteError, jsonError } from "@/lib/server/api";
import { storage } from "@/lib/server/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXT = ["pdf", "png", "jpg", "jpeg", "webp", "bmp", "docx", "pptx", "txt", "md", "csv"];
const MAX_PENDING = 5;
const MAX_BYTES = 50 * 1024 * 1024;

/** رفع الطلاب لكتب المكتبة: تدخل «بانتظار الموافقة» ولا تظهر للآخرين قبل اعتماد الأدمن. */
export async function POST(request: Request) {
  try {
    await requireAccess(request);
    const submitter = createHash("sha256")
      .update((request.headers.get("x-access-key") ?? "").trim())
      .digest("hex")
      .slice(0, 12);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const t = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);

    const pending = await sb<{ id: string }[]>(`materials?status=eq.pending&submitted_by=eq.${submitter}&select=id`);
    if ((pending?.length ?? 0) >= MAX_PENDING) {
      return jsonError(`عندك ${MAX_PENDING} كتب بانتظار الموافقة. انتظر مراجعتها ثم ارفع غيرها.`, 429, "TOO_MANY_PENDING");
    }

    if (b.action === "sign") {
      const ext = t(b.ext, 6).toLowerCase();
      if (!EXT.includes(ext)) return jsonError("صيغة الملف غير مدعومة.", 400, "BAD_REQUEST");
      if (Number(b.size) > MAX_BYTES) return jsonError("الحجم أكبر من 50 ميجابايت.", 413, "PAYLOAD_TOO_LARGE");
      const path = `pending/${crypto.randomUUID()}.${ext}`;
      const { base, data } = await storage(`object/upload/sign/materials/${path}`, {});
      return NextResponse.json({ path, url: base + data.url });
    }

    if (b.action === "add") {
      const path = t(b.path, 120);
      if (!new RegExp(`^pending/[0-9a-f-]{36}\\.(${EXT.join("|")})$`).test(path)) {
        return jsonError("مسار الملف غير صالح.", 400, "BAD_REQUEST");
      }
      const row = {
        title: t(b.title),
        university: t(b.university),
        college: t(b.college),
        course: t(b.course),
        file_path: path,
        status: "pending",
        submitted_by: submitter,
        submitter_note: t(b.note, 300) || null,
        original_name: t(b.originalName) || null,
        size_bytes: Number.isFinite(Number(b.size)) ? Math.round(Number(b.size)) : null,
      };
      if (!row.title || !row.university || !row.college || !row.course) {
        return jsonError("عبّئ الجامعة والكلية والمادة والعنوان.", 400, "BAD_REQUEST");
      }
      await sb("materials", { method: "POST", body: row });
      return NextResponse.json({ ok: true });
    }

    return jsonError("إجراء غير معروف.", 400, "BAD_REQUEST");
  } catch (e) {
    return handleRouteError(e, "materials-submit");
  }
}
