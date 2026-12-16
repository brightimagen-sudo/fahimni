import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/server/admin";
import { handleRouteError, readJsonObject, jsonError } from "@/lib/server/api";
import {
  deleteGithubBook,
  getGithubBranch,
  getGithubLibraryConfig,
  getGithubLibrarySnapshot,
  readGithubBook,
  saveGithubBook,
  saveGithubCategories,
} from "@/lib/server/githubLibrary";
import { normalizeBookForSave, validateBookFile, validateCategories } from "@/lib/shelf/validate";
import type { BookFile } from "@/lib/shelf/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BOOK_ID = /^[a-z0-9][a-z0-9-]{0,80}$/;

export async function GET(request: Request) {
  try {
    requireAdmin(request);
    const config = getGithubLibraryConfig();
    if (!config.configured) {
      return NextResponse.json(
        { configured: false, missing: config.missing },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    const snapshot = await getGithubLibrarySnapshot();
    return NextResponse.json(
      {
        configured: true,
        repo: snapshot.config.repo,
        branch: snapshot.branch,
        repoUrl: `https://github.com/${snapshot.config.repo}`,
        books: snapshot.books,
        categories: snapshot.categories,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleRouteError(error, "admin-library-list");
  }
}

export async function POST(request: Request) {
  try {
    requireAdmin(request);
    if (!getGithubLibraryConfig().configured) {
      return jsonError(
        "إدارة محتوى الرف غير مهيأة. أضف GITHUB_TOKEN وGITHUB_REPOSITORY في متغيرات بيئة Netlify.",
        503,
        "GITHUB_NOT_CONFIGURED",
      );
    }
    const body = await readJsonObject(request);
    if (!body) return jsonError("طلب غير صالح.", 400, "INVALID_JSON");
    const action = typeof body.action === "string" ? body.action : "";
    const branch = await getGithubBranch();

    if (action === "get") {
      const id = typeof body.id === "string" ? body.id.trim() : "";
      if (!BOOK_ID.test(id)) return jsonError("معرّف كتاب غير صالح.", 400, "BAD_ID");
      const found = await readGithubBook(id, branch);
      if (!found) return jsonError("الكتاب غير موجود في المستودع.", 404, "NOT_FOUND");
      return NextResponse.json({ ok: true, book: found.book }, { headers: { "Cache-Control": "no-store" } });
    }

    if (action === "save") {
      const raw = body.book;
      if (!raw || typeof raw !== "object") return jsonError("بيانات الكتاب مفقودة.", 400, "BAD_BOOK");
      const book = normalizeBookForSave(raw as BookFile);
      const id = String(book.meta?.id ?? "");
      if (!BOOK_ID.test(id)) return jsonError("معرّف الكتاب يجب أن يكون أحرفًا إنجليزية صغيرة وأرقامًا وشرطات.", 400, "BAD_ID");
      const errors = validateBookFile(book, `${id}.json`);
      if (errors.length) {
        return NextResponse.json(
          { error: "الكتاب لم يُحفظ — فيه أخطاء تحتاج تصحيحًا.", code: "VALIDATION", errors },
          { status: 422 },
        );
      }
      const commit = await saveGithubBook(book, branch);
      return NextResponse.json({ ok: true, commit }, { headers: { "Cache-Control": "no-store" } });
    }

    if (action === "set_hidden") {
      const id = typeof body.id === "string" ? body.id.trim() : "";
      if (!BOOK_ID.test(id)) return jsonError("معرّف كتاب غير صالح.", 400, "BAD_ID");
      if (typeof body.hidden !== "boolean") return jsonError("قيمة hidden يجب أن تكون true/false.", 400);
      const found = await readGithubBook(id, branch);
      if (!found) return jsonError("الكتاب غير موجود في المستودع.", 404, "NOT_FOUND");
      const book = { ...found.book, meta: { ...found.book.meta, hidden: body.hidden || undefined } };
      if (!body.hidden) delete (book.meta as { hidden?: boolean }).hidden;
      const errors = validateBookFile(book, `${id}.json`);
      if (errors.length) {
        return NextResponse.json({ error: "تعذّر التعديل.", code: "VALIDATION", errors }, { status: 422 });
      }
      const commit = await saveGithubBook(book, branch);
      return NextResponse.json({ ok: true, commit }, { headers: { "Cache-Control": "no-store" } });
    }

    if (action === "delete") {
      const id = typeof body.id === "string" ? body.id.trim() : "";
      if (!BOOK_ID.test(id)) return jsonError("معرّف كتاب غير صالح.", 400, "BAD_ID");
      await deleteGithubBook(id, branch);
      return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    }

    if (action === "save_categories") {
      const value = { categories: body.categories };
      const errors = validateCategories(value);
      if (errors.length) {
        return NextResponse.json(
          { error: "التصنيفات لم تُحفظ — فيه أخطاء تحتاج تصحيحًا.", code: "VALIDATION", errors },
          { status: 422 },
        );
      }
      const commit = await saveGithubCategories(value, branch);
      return NextResponse.json({ ok: true, commit }, { headers: { "Cache-Control": "no-store" } });
    }

    return jsonError("إجراء غير معروف.", 400, "BAD_ACTION");
  } catch (error) {
    return handleRouteError(error, "admin-library");
  }
}
