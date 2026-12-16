import { NextResponse } from "next/server";
import { generateWithAi, type ChatTurn } from "@/lib/server/ai";
import {
  getRequestSize,
  handleRouteError,
  jsonError,
  readJsonObject,
  readUserAi,
} from "@/lib/server/api";
import { requireAccess } from "@/lib/server/access";
import { buildChatSystemPrompt } from "@/lib/prompts";
import { clipDocumentText, meaningfulLength } from "@/lib/text";
import type { StudyMode } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX_REQUEST_BYTES = 1_500_000;
const VALID_MODES: StudyMode[] = ["simple", "exam", "translation"];

export async function POST(request: Request) {
  try {
    // طلبات المفتاح الشخصي تستهلك حصة الطالب عند Google، فلا تُحسب من حده اليومي
    await requireAccess(request, {
      ai: !request.headers.get("x-user-api-key"),
      service: "chat",
    });
    if (getRequestSize(request) > MAX_REQUEST_BYTES) {
      return jsonError(
        "حجم المحادثة كبير جدًا. ابدأ محادثة جديدة ثم حاول مجددًا.",
        413,
        "PAYLOAD_TOO_LARGE",
      );
    }

    const body = await readJsonObject(request);
    if (!body) {
      return jsonError("طلب غير صالح. أعد المحاولة.", 400, "INVALID_JSON");
    }

    const question =
      typeof body.question === "string" ? body.question.trim().slice(0, 2000) : "";
    if (question.length < 2) {
      return jsonError("اكتب سؤالًا واضحًا أولًا.", 400, "EMPTY_QUESTION");
    }

    const documentText =
      typeof body.documentText === "string" ? body.documentText : "";
    const explanation =
      typeof body.explanation === "string" ? body.explanation : "";

    if (
      meaningfulLength(documentText) < 30 &&
      meaningfulLength(explanation) < 30
    ) {
      return jsonError(
        "لا يوجد سياق كافٍ للإجابة. ارفع المحاضرة وأنشئ الشرح أولًا.",
        422,
        "NO_CONTEXT",
      );
    }

    const mode =
      typeof body.mode === "string" && VALID_MODES.includes(body.mode as StudyMode)
        ? (body.mode as StudyMode)
        : "simple";

    const fileName =
      typeof body.fileName === "string" && body.fileName.trim()
        ? body.fileName.trim().slice(0, 200)
        : "محاضرة.pdf";

    const history: ChatTurn[] = [];
    if (Array.isArray(body.history)) {
      for (const rawTurn of body.history.slice(-12)) {
        if (!rawTurn || typeof rawTurn !== "object") continue;
        const turn = rawTurn as { role?: unknown; content?: unknown };
        if (
          (turn.role === "user" || turn.role === "assistant") &&
          typeof turn.content === "string" &&
          turn.content.trim()
        ) {
          history.push({
            role: turn.role,
            content: turn.content.trim().slice(0, 3000),
          });
        }
      }
    }

    const extraContext =
      typeof body.extraContext === "string" ? body.extraContext.trim().slice(0, 2000) : "";

    const clippedDocument = clipDocumentText(documentText, 22_000).text;
    const clippedExplanation = clipDocumentText(explanation, 9_000).text;
    const system = buildChatSystemPrompt({
      fileName,
      mode,
      explanation: clippedExplanation,
      documentText: clippedDocument,
      extraContext,
    });

    const result = await generateWithAi({
      user: readUserAi(request),
      system,
      messages: [...history, { role: "user", content: question }],
      temperature: 0.5,
      maxOutputTokens: 2200,
    });

    const answer = result.text.trim();
    if (!answer) {
      return jsonError(
        "لم يصل رد من مزوّد الذكاء الاصطناعي. أعد المحاولة بعد قليل.",
        502,
        "EMPTY_RESPONSE",
      );
    }

    return NextResponse.json({ answer }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleRouteError(error, "chat");
  }
}
