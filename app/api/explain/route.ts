import { NextResponse } from "next/server";
import { getAiStatus, generateWithAi } from "@/lib/server/ai";
import {
  getRequestSize,
  handleRouteError,
  jsonError,
  readJsonObject,
  readUserAi,
} from "@/lib/server/api";
import {
  buildOverviewSystemPrompt,
  buildOverviewUserPrompt,
  buildPageSystemPrompt,
  buildPageUserPrompt,
  buildQuizSystemPrompt,
  buildQuizUserPrompt,
  buildTranslateSystemPrompt,
  buildTranslateUserPrompt,
  buildExamSystemPrompt,
  buildExamUserPrompt,
  TRANSLATION_LANGUAGES,
} from "@/lib/prompts";
import { requireAccess } from "@/lib/server/access";
import { detectLanguage, meaningfulLength } from "@/lib/text";
import type { PointServiceId } from "@/lib/points";
import type { StudyMode, TextLanguage } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;
export const dynamic = "force-dynamic";

/** A single page (plus small context) per request keeps every call short and reliable. */
const MAX_REQUEST_BYTES = 400_000;
const MAX_PAGE_CHARS = 12_000;
const MAX_CONTEXT_CHARS = 700;
const MAX_OVERVIEW_INPUT_CHARS = 16_000;
const MAX_DIGEST_CHARS = 26_000;
const VALID_MODES: StudyMode[] = ["simple", "exam", "translation"];
const MAX_EXAM_INPUT_CHARS = 20_000;
const EXAM_TYPES = ["mcq", "tf", "short"];
const EXAM_DIFFICULTIES = ["easy", "medium", "hard", "mixed"];
const VALID_LANGUAGES: TextLanguage[] = ["ar", "en", "mixed", "other"];

export async function GET() {
  return NextResponse.json(getAiStatus(), {
    headers: { "Cache-Control": "no-store" },
  });
}

function str(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function int(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) ? value : 0;
}

export async function POST(request: Request) {
  try {
    if (getRequestSize(request) > MAX_REQUEST_BYTES) {
      return jsonError(
        "حجم الطلب كبير جدًا. أعد تحميل الصفحة وحاول مجددًا.",
        413,
        "PAYLOAD_TOO_LARGE",
      );
    }

    const body = await readJsonObject(request);
    if (!body) {
      return jsonError("طلب غير صالح. أعد تحميل الصفحة وحاول مجددًا.", 400, "INVALID_JSON");
    }

    const task = body.task;
    const requestedMode = typeof body.mode === "string" ? body.mode : "";
    const fileName = str(body.fileName, 200).trim() || "محاضرة.pdf";
    const user = readUserAi(request);

    // أي خدمة تخدمها هذه المهمة؟ (لازم لباقة الخدمتين المجانية — الاشتراك الكامل يمر دائمًا).
    let service: PointServiceId = "explain";
    if (task === "overview" || task === "page") {
      service = requestedMode === "exam" ? "summary" : requestedMode === "translation" ? "translation" : "explain";
    } else if (task === "translate") {
      service = "translation";
    } else if (task === "exam" || task === "quiz") {
      service = "exam";
    }

    // طلبات المفتاح الشخصي تستهلك حصة الطالب عند Google، فلا تُحسب من حده اليومي
    await requireAccess(request, {
      ai: !request.headers.get("x-user-api-key"),
      service,
    });

    /* ------------------------------ نبذة عامة ------------------------------ */
    if (task === "overview") {
      const documentText = str(body.documentText, MAX_OVERVIEW_INPUT_CHARS);
      if (meaningfulLength(documentText) < 40) {
        return jsonError("لا يوجد نص كافٍ لإعداد نبذة عن المحاضرة.", 422, "NO_TEXT");
      }

      const result = await generateWithAi({
        user,
        system: buildOverviewSystemPrompt(),
        messages: [
          { role: "user", content: buildOverviewUserPrompt({ fileName, documentText }) },
        ],
        temperature: 0.2,
        maxOutputTokens: 900,
      });

      return NextResponse.json(
        { text: result.text, meta: { provider: result.provider, model: result.model } },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    /* ------------------------------ شرح صفحة ------------------------------ */
    if (task === "page") {
      const mode = body.mode;
      if (typeof mode !== "string" || !VALID_MODES.includes(mode as StudyMode)) {
        return jsonError("وضع الدراسة غير معروف. اختر أحد الأوضاع المتاحة.", 400, "INVALID_MODE");
      }

      const text = str(body.text, MAX_PAGE_CHARS);
      if (meaningfulLength(text) < 20) {
        return jsonError("لا يوجد نص كافٍ في هذه الصفحة.", 422, "NO_TEXT");
      }

      const pageNumber = int(body.pageNumber);
      const pageCount = int(body.pageCount);
      const from = int(body.from);
      const to = int(body.to);
      if (
        pageCount < 1 ||
        pageCount > 5000 ||
        from < 1 ||
        to < from ||
        to > pageCount ||
        pageNumber < from ||
        pageNumber > to
      ) {
        return jsonError(
          "نطاق الصفحات غير صالح. اختر صفحات موجودة فعلًا داخل الملف.",
          400,
          "INVALID_RANGE",
        );
      }

      const suppliedLanguage =
        typeof body.language === "string" && VALID_LANGUAGES.includes(body.language as TextLanguage)
          ? (body.language as TextLanguage)
          : null;

      const studyMode = mode as StudyMode;
      const result = await generateWithAi({
        user,
        system: buildPageSystemPrompt(studyMode),
        messages: [
          {
            role: "user",
            content: buildPageUserPrompt({
              fileName,
              mode: studyMode,
              pageNumber,
              from,
              to,
              pageCount,
              language: suppliedLanguage ?? detectLanguage(text),
              text,
              prevText: str(body.prevText, MAX_CONTEXT_CHARS),
              nextText: str(body.nextText, MAX_CONTEXT_CHARS),
              overview: str(body.overview, 1_600),
              refine: str(body.refine, 20),
              previous: str(body.previous, 4_000),
              partIndex: int(body.partIndex) || 1,
              partCount: int(body.partCount) || 1,
            }),
          },
        ],
        temperature: studyMode === "translation" ? 0.2 : 0.35,
        maxOutputTokens: studyMode === "translation" ? 4096 : 3072,
      });

      if (meaningfulLength(result.text) < 15) {
        return jsonError(
          "وصل رد قصير جدًا من مزوّد الذكاء الاصطناعي. أعد المحاولة.",
          502,
          "INCOMPLETE_RESPONSE",
        );
      }

      return NextResponse.json(
        { text: result.text, meta: { provider: result.provider, model: result.model } },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    /* ------------------------------ ترجمة صفحة ------------------------------ */
    if (task === "translate") {
      const text = str(body.text, MAX_PAGE_CHARS);
      if (meaningfulLength(text) < 20) {
        return jsonError("لا يوجد نص كافٍ في هذه الصفحة.", 422, "NO_TEXT");
      }
      const targetLang = TRANSLATION_LANGUAGES.some((item) => item.code === body.targetLang)
        ? (body.targetLang as string)
        : "ar";

      const result = await generateWithAi({
        user,
        system: buildTranslateSystemPrompt(targetLang, body.keepTerms !== false),
        messages: [
          {
            role: "user",
            content: buildTranslateUserPrompt({
              fileName,
              pageNumber: int(body.pageNumber),
              text,
              prevText: str(body.prevText, MAX_CONTEXT_CHARS),
              nextText: str(body.nextText, MAX_CONTEXT_CHARS),
              overview: str(body.overview, 1_600),
              partIndex: int(body.partIndex) || 1,
              partCount: int(body.partCount) || 1,
            }),
          },
        ],
        temperature: 0.15,
        maxOutputTokens: 6144,
      });

      return NextResponse.json(
        { text: result.text, meta: { provider: result.provider, model: result.model } },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    /* ------------------------------ أسئلة امتحان منظّمة ------------------------------ */
    if (task === "exam") {
      const pagesText = str(body.pagesText, MAX_EXAM_INPUT_CHARS);
      if (meaningfulLength(pagesText) < 60) {
        return jsonError("لا يوجد نص كافٍ لتوليد الأسئلة.", 422, "NO_TEXT");
      }
      const count = Math.min(Math.max(int(body.count) || 5, 1), 12);
      const types = Array.isArray(body.types)
        ? (body.types as unknown[]).filter(
            (item): item is string => typeof item === "string" && EXAM_TYPES.includes(item),
          )
        : [];
      const difficulty =
        typeof body.difficulty === "string" && EXAM_DIFFICULTIES.includes(body.difficulty)
          ? body.difficulty
          : "mixed";
      const firstPage = Math.max(int(body.firstPage), 1);
      const lastPage = Math.max(int(body.lastPage), firstPage);

      const result = await generateWithAi({
        user,
        system: buildExamSystemPrompt(types.length ? types : EXAM_TYPES, difficulty),
        messages: [
          {
            role: "user",
            content: buildExamUserPrompt({ fileName, count, firstPage, lastPage, pagesText }),
          },
        ],
        temperature: 0.5,
        maxOutputTokens: 6144,
        json: true,
      });

      return NextResponse.json(
        { text: result.text, meta: { provider: result.provider, model: result.model } },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    /* ------------------------------ أسئلة امتحان ------------------------------ */
    if (task === "quiz") {
      const digest = str(body.digest, MAX_DIGEST_CHARS);
      if (meaningfulLength(digest) < 60) {
        return jsonError("لا يوجد شرح كافٍ لتوليد الأسئلة بعد.", 422, "NO_TEXT");
      }
      const requested = int(body.count);
      const count = Math.min(Math.max(requested || 6, 3), 12);

      const result = await generateWithAi({
        user,
        system: buildQuizSystemPrompt(),
        messages: [{ role: "user", content: buildQuizUserPrompt({ fileName, count, digest }) }],
        temperature: 0.45,
        maxOutputTokens: 4096,
      });

      return NextResponse.json(
        { text: result.text, meta: { provider: result.provider, model: result.model } },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    return jsonError("نوع الطلب غير معروف.", 400, "INVALID_TASK");
  } catch (error) {
    return handleRouteError(error, "explain");
  }
}
