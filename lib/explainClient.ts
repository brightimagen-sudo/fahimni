import { userAiHeaders } from "./userKey";
import type {
  ApiErrorResponse,
  ExplainSuccessResponse,
  ExplainTask,
} from "./types";

/** أخطاء الاشتراك التي لا تُحلّ بإعادة المحاولة (تنتهي بعد التجديد أو التصحيح). */
export function isAccessBlockCode(code: string | null | undefined): boolean {
  return Boolean(code && code.startsWith("ACCESS_") && code !== "ACCESS_CHECK_FAILED");
}

export class ExplainRequestError extends Error {
  code: string;
  status: number;
  retryable: boolean;
  /** Errors that will fail for every page (bad key, missing model, expired access...) — stop the whole job. */
  fatal: boolean;

  constructor(message: string, options: { code: string; status: number }) {
    super(message);
    this.name = "ExplainRequestError";
    this.code = options.code;
    this.status = options.status;
    this.fatal =
      ["INVALID_API_KEY", "MISSING_API_KEY", "MODEL_NOT_FOUND"].includes(options.code) ||
      isAccessBlockCode(options.code);
    this.retryable =
      !this.fatal &&
      (["RATE_LIMITED", "PROVIDER_UNAVAILABLE", "PROVIDER_TIMEOUT", "PROVIDER_UNREACHABLE",
        "EMPTY_PROVIDER_RESPONSE", "INVALID_PROVIDER_RESPONSE", "INCOMPLETE_RESPONSE",
        "NETWORK", "SERVER_TIMEOUT"].includes(options.code) ||
        options.status >= 500);
  }
}

export async function requestExplain(
  task: ExplainTask,
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<string> {
  let response: Response;
  try {
    response = await fetch("/api/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...userAiHeaders() },
      cache: "no-store",
      signal,
      body: JSON.stringify({ task, ...payload }),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ExplainRequestError(
      "تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة.",
      { code: "NETWORK", status: 0 },
    );
  }

  const data = (await response.json().catch(() => null)) as
    | (Partial<ExplainSuccessResponse> & Partial<ApiErrorResponse>)
    | null;

  if (!response.ok) {
    // A non-JSON error body usually means the host (e.g. Netlify) cut the function off on its time limit.
    const timedOut = !data && (response.status === 502 || response.status === 504);
    throw new ExplainRequestError(
      data?.error ||
        (timedOut
          ? "استغرق الخادم وقتًا أطول من المسموح لهذه الصفحة."
          : "تعذّر إنشاء الشرح الآن. تحقّق من إعدادات مزوّد الذكاء الاصطناعي."),
      { code: data?.code ?? (timedOut ? "SERVER_TIMEOUT" : "UNKNOWN"), status: response.status },
    );
  }

  if (!data?.text) {
    throw new ExplainRequestError("وصل رد غير مكتمل من الخادم.", {
      code: "INCOMPLETE_RESPONSE",
      status: 502,
    });
  }

  return data.text;
}
