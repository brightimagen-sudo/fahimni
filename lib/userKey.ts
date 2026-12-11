/**
 * Bring-your-own-key storage. The key lives only in this browser's
 * localStorage and is sent to our API routes in request headers per call.
 */
export type UserProvider = "gemini" | "openai";

export interface UserAiSettings {
  apiKey: string;
  provider: UserProvider;
  model: string;
}

const STORAGE_KEY = "fahimni:user-ai";

export const EMPTY_USER_AI: UserAiSettings = {
  apiKey: "",
  provider: "gemini",
  model: "",
};

export function loadUserAi(): UserAiSettings {
  if (typeof window === "undefined") return EMPTY_USER_AI;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_USER_AI;
    const parsed = JSON.parse(raw) as Partial<UserAiSettings>;
    return {
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey.trim() : "",
      provider: parsed.provider === "openai" ? "openai" : "gemini",
      model: typeof parsed.model === "string" ? parsed.model.trim() : "",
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
/*  مفتاح الاشتراك + معرّف الجهاز                                       */
/* ------------------------------------------------------------------ */
const ACCESS_STORAGE = "fahimni:access-code";
const DEVICE_STORAGE = "fahimni:device-id";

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
    const existing = window.localStorage.getItem(DEVICE_STORAGE);
    if (existing && existing.length >= 8) return existing;
    const fresh =
      typeof window.crypto?.randomUUID === "function"
        ? window.crypto.randomUUID()
        : `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(DEVICE_STORAGE, fresh);
    return fresh;
  } catch {
    return `tmp${Math.random().toString(36).slice(2, 14)}`;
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
  const { apiKey, provider, model } = loadUserAi();
  if (!apiKey) return headers;
  headers["x-user-api-key"] = apiKey;
  headers["x-user-provider"] = provider;
  if (model && /^[\w./:-]{1,120}$/.test(model)) headers["x-user-model"] = model;
  return headers;
}
