import type { AiProviderId, ProviderStatus } from "@/lib/types";
import { logServerError } from "./errorLog";

type ProviderId = AiProviderId;

export class AiError extends Error {
  status: number;
  code: string;

  constructor(message: string, options: { code: string; status?: number }) {
    super(message);
    this.name = "AiError";
    this.code = options.code;
    this.status = options.status ?? 502;
  }
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export type ReasoningEffort = "low" | "medium" | "high";

interface ResolvedConfig {
  provider: ProviderId;
  apiKey: string;
  baseUrl: string;
  model: string;
  reasoning?: ReasoningEffort;
}

const GEMINI_DEFAULT_BASE = "https://generativelanguage.googleapis.com/v1beta";
const OPENAI_DEFAULT_BASE = "https://api.openai.com/v1";
const OPENROUTER_BASE = "https://openrouter.ai/api/v1";
const EXPERIENTIAL_BASE = "https://api.experientiallabs.ai/v1";
const EXPERIENTIAL_DEFAULT_MODEL = "deepseek-v4.1-flash-1017";
const REQUEST_TIMEOUT_MS = 85_000;
const GEMINI_FALLBACK_MODELS = [
  "gemini-3.1-flash-lite-preview",
  "gemini-3.1-pro-preview",
  "gemini-3.5-flash-lite",
];

function cleanBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, "");
}

/** يشيل محارف الاتجاه والمحارف الخفية والمسافات الزائدة التي قد تلتصق بالقيمة عند اللصق. */
function cleanEnvValue(value: string | undefined): string {
  return (value ?? "")
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "")
    .trim();
}

function rawBaseUrl(): string {
  return cleanBaseUrl(cleanEnvValue(process.env.API_BASE_URL));
}

function rawModel(): string {
  return cleanEnvValue(process.env.API_MODEL ?? process.env.AI_MODEL);
}

function genericKey(): string {
  return cleanEnvValue(process.env.API_KEY);
}

function looksOpenRouterOnly(): boolean {
  if (cleanEnvValue(process.env.OPENAI_API_KEY)) return false;
  const explicit = cleanEnvValue(process.env.API_PROVIDER).toLowerCase();
  if (explicit.includes("openai") && rawBaseUrl().includes("openrouter")) return true;
  if (cleanEnvValue(process.env.OPENROUTER_API_KEY)) return true;
  const key = genericKey();
  return key.startsWith("sk-or-");
}

function detectProvider(): ProviderId {
  const explicit = cleanEnvValue(process.env.API_PROVIDER).toLowerCase();
  const experientialKey = cleanEnvValue(process.env.EXPERIENTIAL_API_KEY);

  // نبحث عن الاسم داخل القيمة بدل المطابقة الحرفية، حتى لا تكسرها مسافة أو محارف مخفية.
  if (explicit.includes("experiential") || experientialKey) {
    return "experiential";
  }
  if (explicit.includes("gemini") || explicit.includes("google")) {
    return "gemini";
  }
  if (
    ["openai", "openrouter", "openai-compatible", "compatible", "groq", "custom"].some(
      (name) => explicit.includes(name),
    )
  ) {
    return "openai";
  }

  const base = rawBaseUrl().toLowerCase();
  if (base.includes("generativelanguage.googleapis.com")) return "gemini";
  if (base.includes("experientiallabs")) return "experiential";
  if (base) return "openai";

  const model = rawModel().toLowerCase();
  const key = genericKey();
  if (cleanEnvValue(process.env.GEMINI_API_KEY) || cleanEnvValue(process.env.GOOGLE_API_KEY)) {
    return "gemini";
  }
  if (cleanEnvValue(process.env.OPENAI_API_KEY) || cleanEnvValue(process.env.OPENROUTER_API_KEY)) {
    return "openai";
  }
  if (key.startsWith("sk-or-")) return "openai";
  if (key.startsWith("AIza") || key.startsWith("AQ.")) return "gemini";
  // مفتاح موجود بصيغة غير صيغة Gemini: غالبًا مفتاح Experiential مع إعداد قديم لمتغير الموديل/المزوّد.
  if (model.startsWith("gemini")) return key ? "experiential" : "gemini";
  if (key) return "experiential";

  return "gemini";
}

function resolveBaseUrl(provider: ProviderId): string {
  const explicit = rawBaseUrl();
  if (explicit) {
    if (provider === "gemini" && !/\/v\d+(beta|alpha)?$/i.test(explicit)) {
      return `${explicit}/v1beta`;
    }
    return explicit.replace(/\/chat\/completions$/i, "");
  }
  if (provider === "gemini") return GEMINI_DEFAULT_BASE;
  if (provider === "experiential") return EXPERIENTIAL_BASE;
  return looksOpenRouterOnly() ? OPENROUTER_BASE : OPENAI_DEFAULT_BASE;
}

function resolveModel(provider: ProviderId): string {
  const model = rawModel();
  const lower = model.toLowerCase();
  // نتجاهل موديلًا محفوظًا من إعداد مزوّد قديم (مثل gemini مع Experiential).
  const forOtherProvider =
    provider === "gemini"
      ? !lower.startsWith("gemini")
      : provider === "experiential"
        ? /^(gemini|gpt|o\d|claude)/.test(lower)
        : lower.startsWith("gemini");
  if (model && !forOtherProvider) return model;

  if (provider === "gemini") return "gemini-3.1-flash-lite";
  if (provider === "experiential") return EXPERIENTIAL_DEFAULT_MODEL;
  return looksOpenRouterOnly() ? "openai/gpt-4o-mini" : "gpt-4o-mini";
}

function resolveApiKey(provider: ProviderId): string {
  if (provider === "gemini") {
    return (
      cleanEnvValue(process.env.GEMINI_API_KEY) ||
      cleanEnvValue(process.env.GOOGLE_API_KEY) ||
      cleanEnvValue(process.env.GOOGLE_GENERATIVE_AI_API_KEY) ||
      genericKey()
    );
  }

  if (provider === "experiential") {
    return (
      cleanEnvValue(process.env.EXPERIENTIAL_API_KEY) ||
      genericKey() ||
      cleanEnvValue(process.env.OPENAI_API_KEY) ||
      cleanEnvValue(process.env.OPENROUTER_API_KEY)
    );
  }

  return (
    cleanEnvValue(process.env.OPENAI_API_KEY) ||
    cleanEnvValue(process.env.OPENROUTER_API_KEY) ||
    genericKey()
  );
}

export interface UserAiOverride {
  apiKey: string;
  provider?: ProviderId;
  model?: string;
  reasoning?: ReasoningEffort;
}

function configFromUser(user: UserAiOverride): ResolvedConfig {
  const key = user.apiKey;
  const provider: ProviderId =
    user.provider ?? (key.startsWith("sk-") ? "openai" : "gemini");
  const openRouter = key.startsWith("sk-or-");
  const baseUrl =
    provider === "gemini"
      ? GEMINI_DEFAULT_BASE
      : provider === "experiential"
        ? EXPERIENTIAL_BASE
        : openRouter
          ? OPENROUTER_BASE
          : OPENAI_DEFAULT_BASE;
  const model =
    user.model ||
    (provider === "gemini"
      ? "gemini-3.1-flash-lite"
      : provider === "experiential"
        ? EXPERIENTIAL_DEFAULT_MODEL
        : openRouter
          ? "openai/gpt-4o-mini"
          : "gpt-4o-mini");
  const reasoning =
    user.reasoning === "low" || user.reasoning === "medium" || user.reasoning === "high"
      ? user.reasoning
      : undefined;
  return { provider, apiKey: key, baseUrl, model, reasoning };
}

function resolveConfig(user?: UserAiOverride | null): ResolvedConfig {
  if (user && user.apiKey) return configFromUser(user);
  const provider = detectProvider();
  const apiKey = resolveApiKey(provider);

  if (!apiKey) {
    throw new AiError(
      "لم يتم إدخال مفتاح الذكاء الاصطناعي بعد. أدخل مفتاح API الخاص بك في خانة «مفتاح API» أعلى الصفحة ثم أعد المحاولة.",
      { code: "MISSING_API_KEY", status: 503 },
    );
  }

  return {
    provider,
    apiKey,
    baseUrl: resolveBaseUrl(provider),
    model: resolveModel(provider),
  };
}

export function getAiStatus(): ProviderStatus {
  const provider = detectProvider();
  return {
    configured: Boolean(resolveApiKey(provider)),
    provider,
    model: resolveModel(provider),
  };
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: GeminiPart[] };
    finishReason?: string;
  }>;
  promptFeedback?: { blockReason?: string };
  error?: { message?: string; status?: string };
}

interface OpenAiResponse {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
    finish_reason?: string;
  }>;
  error?: { message?: string; type?: string; code?: string };
}

async function readErrorPayload(
  response: Response,
): Promise<{ raw: string; message: string; code: string }> {
  let raw = "";
  try {
    raw = await response.text();
  } catch {
    raw = "";
  }

  let message = "";
  let code = "";
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as {
        error?: { message?: string; type?: string; code?: string | number; status?: string };
        message?: string;
      };
      message = parsed.error?.message ?? parsed.message ?? "";
      code = String(parsed.error?.code ?? parsed.error?.status ?? parsed.error?.type ?? "");
    } catch {
      message = raw.slice(0, 300);
    }
  }

  console.error(
    "[fahimni][ai] provider error",
    response.status,
    message.slice(0, 600) || raw.slice(0, 600),
  );

  return { raw, message, code };
}

function mapProviderError(
  response: Response,
  payload: { raw: string; message: string; code: string },
  model: string,
): AiError {
  const status = response.status;
  const detail = `${payload.message} ${payload.code} ${payload.raw}`.toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    detail.includes("api key not valid") ||
    detail.includes("invalid api key") ||
    detail.includes("incorrect api key")
  ) {
    return new AiError(
      "مفتاح API غير صالح أو لا يملك صلاحية لهذا الموديل. تأكد أنك نسخته كاملًا من المزوّد المختار (Google AI Studio أو Experiential Labs) وأن المزوّد صحيح، ثم أعد إدخاله.",
      { code: "INVALID_API_KEY", status: 401 },
    );
  }

  if (status === 404 || detail.includes("model not found") || detail.includes("not found for api version")) {
    return new AiError(
      `لم يتم العثور على الموديل «${model}». غيّر اسم الموديل في إعدادات المفتاح (مثل gemini-2.5-flash) وتأكد أنه متاح لحسابك.`,
      { code: "MODEL_NOT_FOUND", status: 404 },
    );
  }

  if (status === 429) {
    return new AiError(
      "وصلت إلى حد الاستخدام المسموح به لدى مزوّد الذكاء الاصطناعي. انتظر قليلًا ثم حاول مجددًا، أو استخدم مفتاحًا آخر / موديلًا أخف.",
      { code: "RATE_LIMITED", status: 429 },
    );
  }

  if (
    detail.includes("context length") ||
    detail.includes("context_length") ||
    detail.includes("too many tokens") ||
    detail.includes("token limit") ||
    detail.includes("input is too long")
  ) {
    return new AiError(
      "نص المحاضرة أطول من الحد الذي يستوعبه الموديل. اختر عدد صفحات أقل ثم أعد المحاولة.",
      { code: "CONTEXT_TOO_LONG", status: 413 },
    );
  }

  if (status === 400 && (detail.includes("safety") || detail.includes("blocked"))) {
    return new AiError(
      "رفض مزوّد الذكاء الاصطناعي تحليل هذا المحتوى لأسباب تتعلق بالسلامة. جرّب نطاق صفحات آخر أو مزودًا مختلفًا.",
      { code: "CONTENT_BLOCKED", status: 422 },
    );
  }

  if (status >= 500) {
    return new AiError(
      "تعذّر على مزوّد الذكاء الاصطناعي إكمال الطلب الآن. قد تكون الخدمة مشغولة؛ انتظر قليلًا وأعد المحاولة.",
      { code: "PROVIDER_UNAVAILABLE", status: 502 },
    );
  }

  return new AiError(
    "رفض مزوّد الذكاء الاصطناعي هذا الطلب. تحقق من إعدادات الموديل والمفتاح، أو جرّب نطاق صفحات أقل.",
    { code: "PROVIDER_REJECTED", status: 502 },
  );
}

function geminiContents(turns: ChatTurn[]) {
  const contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];

  for (const turn of turns) {
    const role = turn.role === "assistant" ? "model" : "user";
    const last = contents[contents.length - 1];
    if (last && last.role === role) {
      last.parts[0].text += `\n\n${turn.content}`;
    } else {
      contents.push({ role, parts: [{ text: turn.content }] });
    }
  }

  return contents;
}

async function callGeminiModel(
  config: ResolvedConfig,
  model: string,
  system: string,
  turns: ChatTurn[],
  temperature: number,
  maxOutputTokens: number,
  json: boolean,
): Promise<string> {
  const url = `${config.baseUrl}/models/${encodeURIComponent(model)}:generateContent`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": config.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: geminiContents(turns),
        generationConfig: {
          temperature,
          topP: 0.95,
          maxOutputTokens,
          ...(json ? { responseMimeType: "application/json" } : {}),
        },
        safetySettings: [
          { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_ONLY_HIGH" },
          { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_ONLY_HIGH" },
          { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_ONLY_HIGH" },
          { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_ONLY_HIGH" },
        ],
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new AiError(
        "استغرق مزوّد الذكاء الاصطناعي وقتًا طويلًا دون رد. حاول مرة أخرى، أو اختر صفحات أقل لتسريع الشرح.",
        { code: "PROVIDER_TIMEOUT", status: 504 },
      );
    }
    throw new AiError(
      "تعذّر الاتصال بمزوّد الذكاء الاصطناعي. تحقق من اتصالك بالإنترنت ومن صحة API_BASE_URL ثم أعد المحاولة.",
      { code: "PROVIDER_UNREACHABLE", status: 502 },
    );
  }

  if (!response.ok) {
    const payload = await readErrorPayload(response);
    const mapped = mapProviderError(response, payload, model);
    void logServerError({
      source: "ai-provider",
      code: mapped.code,
      status: response.status,
      message: payload.message || mapped.message,
      provider: config.provider,
      model,
    });
    throw mapped;
  }

  let data: GeminiResponse;
  try {
    data = (await response.json()) as GeminiResponse;
  } catch {
    throw new AiError("وصل رد غير مفهوم من مزوّد الذكاء الاصطناعي. أعد المحاولة.", {
      code: "INVALID_PROVIDER_RESPONSE",
      status: 502,
    });
  }

  const candidate = data.candidates?.[0];
  const blocked = data.promptFeedback?.blockReason;
  const text = (candidate?.content?.parts ?? [])
    .filter((part) => part.text && !part.thought)
    .map((part) => part.text)
    .join("")
    .trim();

  if (!text) {
    if (blocked || candidate?.finishReason === "SAFETY") {
      throw new AiError(
        "رفض مزوّد الذكاء الاصطناعي تحليل هذا المحتوى لأسباب تتعلق بالسلامة. جرّب نطاق صفحات آخر أو استخدم مزودًا مختلفًا.",
        { code: "CONTENT_BLOCKED", status: 422 },
      );
    }
    throw new AiError("لم يصل شرح من مزوّد الذكاء الاصطناعي. أعد المحاولة بعد قليل.", {
      code: "EMPTY_PROVIDER_RESPONSE",
      status: 502,
    });
  }

  return text;
}

async function callGemini(
  config: ResolvedConfig,
  system: string,
  turns: ChatTurn[],
  temperature: number,
  maxOutputTokens: number,
  json: boolean,
): Promise<string> {
  const models = [config.model, ...GEMINI_FALLBACK_MODELS].filter(
    (model, index, all) => Boolean(model) && all.indexOf(model) === index,
  );

  let lastError: unknown = null;

  for (let index = 0; index < models.length; index += 1) {
    const model = models[index];
    try {
      return await callGeminiModel(
        config,
        model,
        system,
        turns,
        temperature,
        maxOutputTokens,
        json,
      );
    } catch (error) {
      lastError = error;
      const canTryFallback =
        error instanceof AiError &&
        (error.code === "PROVIDER_UNAVAILABLE" || error.code === "RATE_LIMITED") &&
        index < models.length - 1;

      if (!canTryFallback) throw error;

      console.warn(
        `[fahimni][ai] ${model} is unavailable (${error.code}); trying ${models[index + 1]}`,
      );
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new AiError(
        "تعذّر على مزوّد الذكاء الاصطناعي إكمال الطلب الآن. حاول مرة أخرى بعد قليل.",
        { code: "PROVIDER_UNAVAILABLE", status: 502 },
      );
}

async function callOpenAi(
  config: ResolvedConfig,
  system: string,
  turns: ChatTurn[],
  temperature: number,
  maxOutputTokens: number,
): Promise<string> {
  const url = `${config.baseUrl}/chat/completions`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${config.apiKey}`,
  };

  if (config.baseUrl.includes("openrouter.ai")) {
    headers["HTTP-Referer"] =
      process.env.NEXT_PUBLIC_SITE_URL?.trim() || "http://localhost:3000";
    headers["X-Title"] = "Fahimni — فَهِّمني";
  }

  const requestBody = (withReasoning: boolean) => ({
    model: config.model,
    messages: [
      { role: "system", content: system },
      ...turns.map((turn) => ({ role: turn.role, content: turn.content })),
    ],
    temperature,
    max_tokens: maxOutputTokens,
    ...(withReasoning && config.reasoning ? { reasoning_effort: config.reasoning } : {}),
  });
  const send = (withReasoning: boolean) =>
    fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody(withReasoning)),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      cache: "no-store",
    });

  let response: Response;
  try {
    response = await send(Boolean(config.reasoning));
    // بعض الموديلات لا تدعم reasoning_effort؛ نعيد المحاولة مرة واحدة بدونه بدل إفشال الشرح.
    if (!response.ok && config.reasoning && (response.status === 400 || response.status === 422)) {
      const detail = await response
        .clone()
        .text()
        .catch(() => "");
      if (/reasoning/i.test(detail)) {
        response = await send(false);
      }
    }
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new AiError(
        "استغرق مزوّد الذكاء الاصطناعي وقتًا طويلًا دون رد. حاول مرة أخرى، أو اختر صفحات أقل لتسريع الشرح.",
        { code: "PROVIDER_TIMEOUT", status: 504 },
      );
    }
    throw new AiError(
      "تعذّر الاتصال بمزوّد الذكاء الاصطناعي. تحقق من اتصالك بالإنترنت ومن صحة API_BASE_URL ثم أعد المحاولة.",
      { code: "PROVIDER_UNREACHABLE", status: 502 },
    );
  }

  if (!response.ok) {
    const payload = await readErrorPayload(response);
    const mapped = mapProviderError(response, payload, config.model);
    void logServerError({
      source: "ai-provider",
      code: mapped.code,
      status: response.status,
      message: payload.message || mapped.message,
      provider: config.provider,
      model: config.model,
    });
    throw mapped;
  }

  let data: OpenAiResponse;
  try {
    data = (await response.json()) as OpenAiResponse;
  } catch {
    throw new AiError("وصل رد غير مفهوم من مزوّد الذكاء الاصطناعي. أعد المحاولة.", {
      code: "INVALID_PROVIDER_RESPONSE",
      status: 502,
    });
  }

  const choice = data.choices?.[0];
  const content = choice?.message?.content;
  let text = "";

  if (typeof content === "string") {
    text = content;
  } else if (Array.isArray(content)) {
    text = content
      .map((part) => (typeof part === "string" ? part : part?.text ?? ""))
      .join("");
  }

  text = text.trim();

  if (!text) {
    if (choice?.finish_reason === "content_filter") {
      throw new AiError(
        "رفض مزوّد الذكاء الاصطناعي تحليل هذا المحتوى لأسباب تتعلق بالسلامة. جرّب نطاق صفحات آخر أو مزودًا مختلفًا.",
        { code: "CONTENT_BLOCKED", status: 422 },
      );
    }
    throw new AiError("لم يصل شرح من مزوّد الذكاء الاصطناعي. أعد المحاولة بعد قليل.", {
      code: "EMPTY_PROVIDER_RESPONSE",
      status: 502,
    });
  }

  return text;
}

export async function generateWithAi(options: {
  system: string;
  messages: ChatTurn[];
  temperature?: number;
  maxOutputTokens?: number;
  /** Ask the model for strict JSON (enforced on Gemini; other providers rely on the prompt). */
  json?: boolean;
  user?: UserAiOverride | null;
}): Promise<{ text: string; provider: ProviderId; model: string }> {
  const config = resolveConfig(options.user);
  const temperature = options.temperature ?? 0.4;
  const maxOutputTokens = options.maxOutputTokens ?? 6000;

  const text =
    config.provider === "gemini"
      ? await callGemini(
          config,
          options.system,
          options.messages,
          temperature,
          maxOutputTokens,
          Boolean(options.json),
        )
      : await callOpenAi(
          config,
          options.system,
          options.messages,
          temperature,
          maxOutputTokens,
        );

  return { text, provider: config.provider, model: config.model };
}
