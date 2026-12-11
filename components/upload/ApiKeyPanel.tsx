"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Eye, EyeOff, KeyRound, Trash2 } from "lucide-react";
import {
  EMPTY_USER_AI,
  clearUserAi,
  loadUserAi,
  saveUserAi,
  type UserAiSettings,
  type UserProvider,
} from "@/lib/userKey";

interface ApiKeyPanelProps {
  /** True when the site owner already configured a server-side key. */
  serverConfigured: boolean;
  onKeyChange?: (hasKey: boolean) => void;
}

export function ApiKeyPanel({ serverConfigured, onKeyChange }: ApiKeyPanelProps) {
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState<UserAiSettings>(EMPTY_USER_AI);
  const [draft, setDraft] = useState<UserAiSettings>(EMPTY_USER_AI);
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    const current = loadUserAi();
    setSaved(current);
    setDraft(current);
    setOpen(!current.apiKey && !serverConfigured);
    onKeyChange?.(Boolean(current.apiKey));
    setLoaded(true);
  }, [serverConfigured, onKeyChange]);

  if (!loaded) return null;

  const hasSavedKey = Boolean(saved.apiKey);
  const dirty =
    draft.apiKey.trim() !== saved.apiKey ||
    draft.provider !== saved.provider ||
    draft.model.trim() !== saved.model;

  const handleSave = () => {
    const next: UserAiSettings = {
      apiKey: draft.apiKey.replace(/\s+/g, ""),
      provider: draft.provider,
      model: draft.model.trim(),
    };
    if (!next.apiKey) return;
    saveUserAi(next);
    setSaved(next);
    setDraft(next);
    onKeyChange?.(true);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2500);
    setOpen(false);
  };

  const handleClear = () => {
    clearUserAi();
    setSaved(EMPTY_USER_AI);
    setDraft(EMPTY_USER_AI);
    onKeyChange?.(false);
    setOpen(!serverConfigured);
  };

  const setProvider = (provider: UserProvider) => setDraft((d) => ({ ...d, provider }));

  return (
    <div className="mt-4 rounded-xl border border-gold/20 bg-gold/[0.045] p-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-start"
        aria-expanded={open}
      >
        <span className="flex items-center gap-2 text-[11px] font-medium text-amber-100">
          <KeyRound className="h-4 w-4 text-gold-light" />
          مفتاح API
          {hasSavedKey ? (
            <span className="inline-flex items-center gap-1 text-[10px] font-normal text-emerald-300/90">
              <CheckCircle2 className="h-3 w-3" />
              {justSaved ? "تم الحفظ" : "مفتاحك محفوظ في متصفحك"}
            </span>
          ) : serverConfigured ? (
            <span className="text-[10px] font-normal text-amber-100/50">(اختياري)</span>
          ) : (
            <span className="text-[10px] font-normal text-amber-100/60">مطلوب لتشغيل الشرح</span>
          )}
        </span>
        <span className="text-[10px] text-amber-100/50">{open ? "إخفاء" : "تعديل"}</span>
      </button>

      {open ? (
        <div className="mt-3 space-y-3">
          <p className="text-[10px] leading-5 text-amber-100/55">
            أدخل مفتاح الذكاء الاصطناعي الخاص بك. يُحفظ داخل متصفحك فقط ويُرسل مع كل طلب
            مباشرة إلى المزوّد، ولا نخزّنه على خوادمنا.
          </p>

          <div className="flex gap-2">
            {(
              [
                ["gemini", "Gemini"],
                ["openai", "OpenAI / OpenRouter"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setProvider(id)}
                className={
                  "flex-1 rounded-lg border px-2 py-1.5 text-[10px] transition " +
                  (draft.provider === id
                    ? "border-gold/50 bg-gold/15 text-amber-100"
                    : "border-white/10 bg-sheet text-slate-400 hover:border-white/20")
                }
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative">
            <input
              dir="ltr"
              type={visible ? "text" : "password"}
              value={draft.apiKey}
              onChange={(e) => setDraft((d) => ({ ...d, apiKey: e.target.value }))}
              placeholder={draft.provider === "gemini" ? "AIza…" : "sk-…"}
              autoComplete="off"
              spellCheck={false}
              aria-label="مفتاح API"
              className="w-full rounded-lg border border-white/10 bg-sheet py-2 pe-9 ps-3 font-mono text-[11px] text-slate-200 outline-none placeholder:text-slate-600 focus:border-gold/50"
            />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? "إخفاء المفتاح" : "إظهار المفتاح"}
              className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
            >
              {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>

          <input
            dir="ltr"
            type="text"
            value={draft.model}
            onChange={(e) => setDraft((d) => ({ ...d, model: e.target.value }))}
            placeholder={
              draft.provider === "gemini"
                ? "الموديل (اختياري) — مثال: gemini-2.5-flash"
                : "الموديل (اختياري) — مثال: gpt-4o-mini"
            }
            autoComplete="off"
            spellCheck={false}
            aria-label="اسم الموديل"
            className="w-full rounded-lg border border-white/10 bg-sheet px-3 py-2 font-mono text-[11px] text-slate-200 outline-none placeholder:text-slate-600 focus:border-gold/50"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[10px] text-sky-300/80 hover:text-sky-200"
            >
              احصل على مفتاح Gemini مجاني
              <ExternalLink className="h-3 w-3" />
            </a>
            <div className="flex gap-2">
              {hasSavedKey ? (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-[10px] text-slate-400 hover:border-red-400/40 hover:text-red-300"
                >
                  <Trash2 className="h-3 w-3" />
                  حذف
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleSave}
                disabled={!draft.apiKey.trim() || (hasSavedKey && !dirty)}
                className="rounded-lg bg-gold/90 px-3 py-1.5 text-[10px] font-semibold text-black transition hover:bg-gold disabled:cursor-not-allowed disabled:opacity-40"
              >
                حفظ المفتاح
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
