import { NextResponse } from "next/server";
import { AiError, type UserAiOverride } from "./ai";
import { logServerError } from "./errorLog";

export function jsonError(
  message: string,
  status = 400,
  code = "BAD_REQUEST",
): NextResponse {
  return NextResponse.json({ error: message, code }, { status });
}

export async function readJsonObject(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function handleRouteError(error: unknown, context: string): NextResponse {
  if (error instanceof AiError) {
    return jsonError(error.message, error.status, error.code);
  }

  console.error(`[fahimni][${context}]`, error);
  void logServerError({
    source: context,
    code: "INTERNAL_ERROR",
    status: 500,
    message: error instanceof Error ? error.message : String(error),
  });
  return jsonError(
    "حدث خطأ غير متوقع أثناء معالجة الطلب. أعد المحاولة بعد قليل.",
    500,
    "INTERNAL_ERROR",
  );
}

export function getRequestSize(request: Request): number {
  const header = request.headers.get("content-length");
  if (!header) return 0;
  const size = Number(header);
  return Number.isFinite(size) ? size : 0;
}

/** Reads the visitor's own API key (bring-your-own-key) from request headers. */
export function readUserAi(request: Request): UserAiOverride | null {
  const apiKey = (request.headers.get("x-user-api-key") ?? "").trim();
  if (!apiKey) return null;
  if (apiKey.length > 512 || /[\s\u0000-\u001f]/.test(apiKey)) {
    throw new AiError("صيغة مفتاح API غير صحيحة. انسخه كاملاً بدون مسافات.", {
      code: "INVALID_API_KEY",
      status: 401,
    });
  }
  const providerHeader = (request.headers.get("x-user-provider") ?? "").toLowerCase();
  const provider =
    providerHeader === "gemini"
      ? "gemini"
      : providerHeader === "experiential" ||
          providerHeader === "experientiallabs" ||
          providerHeader === "experiential-labs"
        ? "experiential"
        : providerHeader === "openai"
          ? "openai"
          : undefined;
  const modelHeader = (request.headers.get("x-user-model") ?? "").trim();
  const model = /^[\w./:-]{1,120}$/.test(modelHeader) ? modelHeader : undefined;
  const reasoningHeader = (request.headers.get("x-user-reasoning") ?? "").toLowerCase();
  const reasoning =
    reasoningHeader === "low" || reasoningHeader === "medium" || reasoningHeader === "high"
      ? reasoningHeader
      : undefined;
  return { apiKey, provider, model, reasoning };
}
