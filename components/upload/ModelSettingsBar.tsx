"use client";

import { useEffect, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import {
  CUSTOM_MODEL,
  EFFORTS,
  MODEL_PRESETS,
  isPresetModel,
} from "@/lib/aiOptions";
import {
  loadModelPrefs,
  loadUserAi,
  saveModelPrefs,
  saveUserAi,
  type ReasoningEffort,
} from "@/lib/userKey";
import { buttonStyles } from "@/lib/ui";

const KEY_EVENT = "fahimni:key-changed";
const MODEL_RE = /^[\w./:-]{1,120}$/;

/**
 * اختيار الموديل وقوة التفكير في بطاقة مستقلة أعلى المفاتيح.
 * يُحفظ في المتصفح فورًا، ويُطبَّق على مفتاح Experiential Labs عند استخدامه.
 */
export function ModelSettingsBar() {
  const [loaded, setLoaded] = useState(false);
  const [modelSelect, setModelSelect] = useState("");
  const [customModel, setCustomModel] = useState("");
  const [effort, setEffort] = useState<ReasoningEffort>("");
  const [hasExperientialKey, setHasExperientialKey] = useState(false);
  const [hasOtherKey, setHasOtherKey] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "error" | "info" } | null>(null);

  useEffect(() => {
    const sync = () => {
      const prefs = loadModelPrefs();
      if (isPresetModel(prefs.model)) {
        setModelSelect(prefs.model);
        setCustomModel("");
      } else {
        setModelSelect(CUSTOM_MODEL);
        setCustomModel(prefs.model);
      }
      setEffort(prefs.reasoning);
      const current = loadUserAi();
      setHasExperientialKey(Boolean(current.apiKey) && current.provider === "experiential");
      setHasOtherKey(Boolean(current.apiKey) && current.provider !== "experiential");
      setLoaded(true);
    };
    sync();
    window.addEventListener(KEY_EVENT, sync);
    return () => window.removeEventListener(KEY_EVENT, sync);
  }, []);

  if (!loaded) return null;

  const persist = (model: string, reasoning: ReasoningEffort) => {
    saveModelPrefs({ model, reasoning });
    // إن وُجد مفتاح Experiential مفعّل نحدّث إعداداته أيضًا لتُرسل مع الطلب القادم
    const current = loadUserAi();
    if (current.apiKey && current.provider === "experiential") {
      saveUserAi({ ...current, model, reasoning });
    }
    window.dispatchEvent(new Event(KEY_EVENT));
  };

  const trimmedCustom = customModel.trim();
  const customMissing = modelSelect === CUSTOM_MODEL && !trimmedCustom;
  const customInvalid =
    modelSelect === CUSTOM_MODEL && Boolean(trimmedCustom) && !MODEL_RE.test(trimmedCustom);

  const onModelChange = (nextModel: string) => {
    setMessage(null);
    if (nextModel === CUSTOM_MODEL) {
      setModelSelect(CUSTOM_MODEL);
      return;
    }
    setModelSelect(nextModel);
    setCustomModel("");
    persist(nextModel, effort);
  };

  const onEffortChange = (nextEffort: ReasoningEffort) => {
    setMessage(null);
    setEffort(nextEffort);
    if (modelSelect === CUSTOM_MODEL) {
      if (MODEL_RE.test(trimmedCustom)) persist(trimmedCustom, nextEffort);
      return;
    }
    persist(modelSelect, nextEffort);
  };

  const saveCustom = () => {
    if (customMissing) {
      setMessage({ text: "اكتب اسم الموديل المخصص أولًا.", tone: "error" });
      return;
    }
    if (customInvalid) {
      setMessage({ text: "اسم الموديل المخصص فيه رموز غير مسموحة.", tone: "error" });
      return;
    }
    setMessage(null);
    persist(trimmedCustom, effort);
  };

  const hint = hasExperientialKey
    ? "اختيارك يُطبَّق الآن على مفتاح Experiential Labs المفعّل."
    : hasOtherKey
      ? "اختيارك محفوظ لمفتاح Experiential Labs؛ مفتاح Gemini الحالي لا يتغيّر."
      : "اختيارك يُحفظ في متصفحك ويُطبَّق عند استخدام مفتاح Experiential Labs الخاص بك.";

  return (
    <section
      aria-labelledby="model-settings-title"
      className="rounded-xl border border-brand/40 bg-sheet px-4 py-3.5"
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h2 id="model-settings-title" className="text-[15px] font-semibold text-white">
            الموديل وقوة التفكير
          </h2>
          <p className="mt-0.5 text-[13px] leading-6 text-slate-400">{hint}</p>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="ai-model-select" className="mb-1.5 block text-[13.5px] font-medium text-slate-300">
            الموديل
          </label>
          <select
            id="ai-model-select"
            value={modelSelect}
            onChange={(event) => onModelChange(event.target.value)}
            className="focus-ring w-full rounded-lg border border-white/20 bg-sheet px-3 py-2.5 text-[14px] text-white"
          >
            {MODEL_PRESETS.map((option) => (
              <option key={option.id || "auto"} value={option.id}>
                {option.label}
              </option>
            ))}
            <option value={CUSTOM_MODEL}>موديل مخصص…</option>
          </select>
        </div>
        <div>
          <label htmlFor="ai-effort-select" className="mb-1.5 block text-[13.5px] font-medium text-slate-300">
            قوة التفكير
          </label>
          <select
            id="ai-effort-select"
            value={effort}
            onChange={(event) => onEffortChange(event.target.value as ReasoningEffort)}
            className="focus-ring w-full rounded-lg border border-white/20 bg-sheet px-3 py-2.5 text-[14px] text-white"
          >
            {EFFORTS.map((option) => (
              <option key={option.id || "auto"} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {modelSelect === CUSTOM_MODEL ? (
        <div className="mt-3">
          <label htmlFor="ai-custom-model" className="mb-1.5 block text-[13.5px] font-medium text-slate-300">
            اسم الموديل المخصص
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="ai-custom-model"
              dir="ltr"
              type="text"
              value={customModel}
              onChange={(event) => {
                setCustomModel(event.target.value);
                setMessage(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") saveCustom();
              }}
              placeholder="مثال: deepseek-v4.1-flash-1017"
              autoComplete="off"
              spellCheck={false}
              className="focus-ring w-full max-w-md rounded-lg border border-white/20 bg-sheet px-3 py-2 font-mono text-[14px] text-white placeholder:text-slate-600"
            />
            <button type="button" onClick={saveCustom} className={buttonStyles("secondary", "sm")}>
              حفظ الموديل
            </button>
          </div>
        </div>
      ) : null}

      <p aria-live="polite" className="mt-2 min-h-[1.25rem] text-[13.5px] leading-6">
        {message ? (
          <span className={message.tone === "error" ? "text-pen-dark" : "text-slate-400"}>
            {message.text}
          </span>
        ) : null}
      </p>

      <p className="text-[13px] leading-6 text-slate-500">
        «تلقائي» للموديل يستخدم DeepSeek V4.1 Flash 1017، و«تلقائي» لقوة التفكير يترك الاختيار للمزوّد. تُطبَّق قوة التفكير على الموديلات التي تدعمها.
      </p>
    </section>
  );
}
