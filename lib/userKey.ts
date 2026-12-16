/**
 * Bring-your-own-key storage. The key lives only in this browser's
 * localStorage and is sent to our API routes in request headers per call.
 */
export type UserProvider = "gemini" | "experiential" | "openai";
export type ReasoningEffort = "" | "low" | "medium" | "high";

export interface UserAiSettings {
  apiKey: string;
  provider: UserProvider;
  model: string;
  /** قوة التفكير للمزوّدات المتوافقة مع OpenAI؛ الفراغ = تلقائي (بدون إرسالها). */
  reasoning: ReasoningEffort;
}

const STORAGE_KEY = "fahimni:user-ai";

export const EMPTY_USER_AI: UserAiSettings = {
  apiKey: "",
  provider: "gemini",
  model: "",
  reasoning: "",
};

function normalizeProvider(value: unknown): UserProvider {
  if (value === "openai") return "openai";
  if (value === "experiential" || value === "experientiallabs" || value === "experiential-labs") {
    return "experiential";
  }
  return "gemini";
}

function normalizeReasoning(value: unknown): ReasoningEffort {
  return value === "low" || value === "medium" || value === "high" ? value : "";
}

export function loadUserAi(): UserAiSettings {
  if (typeof window === "undefined") return EMPTY_USER_AI;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_USER_AI;
    const parsed = JSON.parse(raw) as Partial<UserAiSettings>;
    return {
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey.trim() : "",
      provider: normalizeProvider(parsed.provider),
      model: typeof parsed.model === "string" ? parsed.model.trim() : "",
      reasoning: normalizeReasoning(parsed.reasoning),
    };
  } catch {
    return EMPTY_USER_AI;
  }
}

export function saveUserAi(settings: UserAiSettings): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        apiKey: settings.apiKey.trim(),
        provider: settings.provider,
        model: settings.model.trim(),
        reasoning: normalizeReasoning(settings.reasoning),
      }),
    );
  } catch {
    /* storage unavailable (private mode) — the key just won't persist */
  }
}

export function clearUserAi(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/*  اختيار الموديل وقوة التفكير (يُختار قبل المفتاح ويُطبَّق مع Experiential) */
/* ------------------------------------------------------------------ */
export interface ModelPrefs {
  model: string;
  reasoning: ReasoningEffort;
}

const MODEL_PREFS_KEY = "fahimni:model-prefs";
const EMPTY_MODEL_PREFS: ModelPrefs = { model: "", reasoning: "" };

export function loadModelPrefs(): ModelPrefs {
  if (typeof window === "undefined") return EMPTY_MODEL_PREFS;
  try {
    const raw = window.localStorage.getItem(MODEL_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ModelPrefs>;
      return {
        model: typeof parsed.model === "string" ? parsed.model.trim() : "",
        reasoning: normalizeReasoning(parsed.reasoning),
      };
    }
    // ترحيل: الإصدار السابق كان يحفظ الموديل وقوة التفكير داخل بيانات المفتاح فقط
    const legacy = loadUserAi();
    if (legacy.apiKey && legacy.provider === "experiential") {
      return { model: legacy.model, reasoning: legacy.reasoning };
    }
  } catch {
    /* ignore */
  }
  return EMPTY_MODEL_PREFS;
}

export function saveModelPrefs(prefs: ModelPrefs): void {
  try {
    window.localStorage.setItem(
      MODEL_PREFS_KEY,
      JSON.stringify({
        model: prefs.model.trim(),
        reasoning: normalizeReasoning(prefs.reasoning),
      }),
    );
  } catch {
    /* ignore */
  }
}

/* ------------------------------------------------------------------ */
/*  مفتاح الاشتراك + معرّف الجهاز                                       */
/* ------------------------------------------------------------------ */
const ACCESS_STORAGE = "fahimni:access-code";
const DEVICE_STORAGE = "fahimni:device-id";
const DEVICE_COOKIE = "fahimni_device_id";
const DEVICE_MAX_AGE = 400 * 24 * 60 * 60;

function validDeviceId(value: string | null | undefined): string {
  const clean = (value ?? "").trim();
  return clean.length >= 8 && clean.length <= 80 ? clean : "";
}

function readDeviceCookie(): string {
  try {
    for (const part of document.cookie.split(";")) {
      const index = part.indexOf("=");
      if (index < 0) continue;
      if (part.slice(0, index).trim() === DEVICE_COOKIE) {
        return validDeviceId(decodeURIComponent(part.slice(index + 1).trim()));
      }
    }
  } catch {
    /* ignore */
  }
  return "";
}

function writeDeviceCookie(id: string): void {
  try {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${DEVICE_COOKIE}=${encodeURIComponent(id)}; Max-Age=${DEVICE_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
  } catch {
    /* ignore */
  }
}

export function loadAccessCode(): string {
  if (typeof window === "undefined") return "";
  try {
    return (window.localStorage.getItem(ACCESS_STORAGE) ?? "").trim();
  } catch {
    return "";
  }
}

export function saveAccessCode(code: string): void {
  try {
    window.localStorage.setItem(ACCESS_STORAGE, code.trim());
  } catch {
    /* التخزين غير متاح */
  }
}

export function clearAccessCode(): void {
  try {
    window.localStorage.removeItem(ACCESS_STORAGE);
  } catch {
    /* ignore */
  }
}

/** معرّف عشوائي يُنشأ مرة واحدة لكل متصفح، لنحدّ من مشاركة المفتاح بين أجهزة كثيرة. */
export function getDeviceId(): string {
  if (typeof window === "undefined") return "";
  try {
    const stored = validDeviceId(window.localStorage.getItem(DEVICE_STORAGE));
    const cookie = readDeviceCookie();
    // نقرأ من localStorage أولًا ثم الكوكيز؛ لو ضاع أحد المخزنين نستعيده من الثاني بدل إنشاء جهاز جديد.
    const existing = stored || cookie;
    if (existing) {
      if (!stored) window.localStorage.setItem(DEVICE_STORAGE, existing);
      if (!cookie) writeDeviceCookie(existing);
      return existing;
    }
    const fresh =
      typeof window.crypto?.randomUUID === "function"
        ? window.crypto.randomUUID()
        : `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(DEVICE_STORAGE, fresh);
    writeDeviceCookie(fresh);
    return fresh;
  } catch {
    return readDeviceCookie() || `tmp${Math.random().toString(36).slice(2, 14)}`;
  }
}

export function accessHeaders(code?: string): Record<string, string> {
  const value = (code ?? loadAccessCode()).trim();
  if (!value) return {};
  return { "x-access-key": value, "x-device-id": getDeviceId() };
}

/** Headers to attach to every /api/explain and /api/chat request. */
export function userAiHeaders(): Record<string, string> {
  const headers: Record<string, string> = { ...accessHeaders() };
  const { apiKey, provider, model, reasoning } = loadUserAi();
  if (!apiKey) return headers;
  headers["x-user-api-key"] = apiKey;
  headers["x-user-provider"] = provider;
  if (model && /^[\w./:-]{1,120}$/.test(model)) headers["x-user-model"] = model;
  if (reasoning) headers["x-user-reasoning"] = reasoning;
  return headers;
}
