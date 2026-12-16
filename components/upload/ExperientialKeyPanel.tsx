"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Trash2,
} from "lucide-react";
import { EMPTY_USER_AI, clearUserAi, loadUserAi, saveUserAi, type UserAiSettings } from "@/lib/userKey";
import { buttonStyles } from "@/lib/ui";

interface ExperientialKeyPanelProps {
  onKeyChange?: (hasKey: boolean) => void;
}

const KEY_EVENT = "fahimni:key-changed";
const SIGNUP_URL = "https://www.experientiallabs.ai/";
const MODELS_URL = "https://api.experientiallabs.ai/v1/models";

/** يتحقق من المفتاح عند Experiential Labs قبل حفظه. "unknown" = تعذّر الفحص (CORS/إنترنت) فنحفظه دون منع. */
async function testKey(key: string): Promise<"ok" | "invalid" | "unknown"> {
  try {
    const response = await fetch(MODELS_URL, {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (response.ok) return "ok";
    if (response.status === 400 || response.status === 401 || response.status === 403) return "invalid";
    return "unknown";
  } catch {
    return "unknown";
  }
}

const STEPS = [
  { title: "افتح Experiential Labs", body: "سجّل الدخول بحسابك أو أنشئ حسابًا جديدًا." },
  { title: "أنشئ مفتاح API وانسخه", body: "من صفحة المفاتيح (Keys) أنشئ مفتاحًا وانسخه كاملًا." },
  { title: "الصقه هنا واحفظ", body: "اضغط «لصق» أو الصقه يدويًا في الخانة أدناه، ثم «حفظ وتجربة المفتاح»." },
];

const CSS = `
@keyframes fh-blue-pop { 0% { transform: scale(.97); } 50% { transform: scale(1.02); } 100% { transform: scale(1); } }
.fh-blue-pop { animation: fh-blue-pop .45s ease-out; }
@media (prefers-reduced-motion: reduce) { .fh-blue-pop { animation: none !important; } }
`;

export function ExperientialKeyPanel({ onKeyChange }: ExperientialKeyPanelProps) {
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState<UserAiSettings>(EMPTY_USER_AI);
  const [value, setValue] = useState("");
  const [model, setModel] = useState("");
  const [visible, setVisible] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "error" | "info" } | null>(null);
  const [popped, setPopped] = useState(false);
  const root = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const current = loadUserAi();
    setSaved(current);
    setModel(current.model);
    onKeyChange?.(Boolean(current.apiKey));
    setLoaded(true);
  }, [onKeyChange]);

  // مزامنة الحالة لما يحفظ الطالب مفتاحًا من البطاقة الثانية (Gemini)
  useEffect(() => {
    const sync = () => {
      const current = loadUserAi();
      setSaved(current);
      if (!editing) setModel(current.model);
    };
    window.addEventListener(KEY_EVENT, sync);
    return () => window.removeEventListener(KEY_EVENT, sync);
  }, [editing]);

  if (!loaded) return null;

  const hasExperientialKey = Boolean(saved.apiKey) && saved.provider === "experiential";
  const hasOtherKey = Boolean(saved.apiKey) && saved.provider !== "experiential";
  const clean = value.replace(/\s+/g, "");
  const looksValid = /^[\w.-]{16,}$/.test(clean);

  const announce = () => window.dispatchEvent(new Event(KEY_EVENT));

  const paste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).replace(/\s+/g, "");
      if (text) {
        setValue(text);
        setMessage(null);
      } else {
        setMessage({ text: "الحافظة فارغة. انسخ المفتاح من Experiential Labs أولًا.", tone: "error" });
      }
    } catch {
      setMessage({ text: "المتصفح لم يسمح بالوصول للحافظة. الصق المفتاح يدويًا (Ctrl+V).", tone: "info" });
      input.current?.focus();
    }
  };

  const save = async () => {
    if (!clean) return;
    if (!/^[\w.-]{16,}$/.test(clean)) {
      setMessage({ text: "المفتاح قصير أو فيه رموز غير صحيحة. انسخه كاملًا من Experiential Labs بدون مسافات.", tone: "error" });
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await testKey(clean);
    setBusy(false);
    if (result === "invalid") {
      setMessage({ text: "رفض Experiential Labs هذا المفتاح. تأكد أنك نسخته كاملًا، أو أنشئ مفتاحًا جديدًا.", tone: "error" });
      return;
    }
    const next: UserAiSettings = { apiKey: clean, provider: "experiential", model: model.trim() };
    saveUserAi(next);
    setSaved(next);
    setValue("");
    setEditing(false);
    setVisible(false);
    onKeyChange?.(true);
    announce();
    setPopped(true);
    window.setTimeout(() => setPopped(false), 900);
    if (result === "unknown") {
      setMessage({ text: "حفظنا المفتاح، لكن تعذّر فحصه الآن. إن لم يعمل الشرح تأكد من صحته.", tone: "info" });
    }
  };

  const remove = () => {
    clearUserAi();
    setSaved(EMPTY_USER_AI);
    setModel("");
    setValue("");
    setEditing(false);
    setMessage(null);
    onKeyChange?.(false);
    announce();
  };

  /* ------------------------- المفتاح جاهز: شريط مختصر ------------------------- */
  if (hasExperientialKey && !editing) {
    return (
      <section ref={root} id="experiential-key" aria-label="مفتاح Experiential Labs" className="scroll-mt-28">
        <style>{CSS}</style>
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/40 bg-sheet px-4 py-3 ${popped ? "fh-blue-pop" : ""}`}
        >
          <p className="flex items-center gap-2 text-[14.5px] text-white">
            <CheckCircle2 className="h-5 w-5 text-brand" aria-hidden="true" />
            مفتاح Experiential Labs مفعّل. تقدر تبدأ المذاكرة.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(true)} className={buttonStyles("secondary", "sm")}>
              تغيير المفتاح
            </button>
            <button type="button" onClick={remove} className={buttonStyles("ghost", "sm")}>
              <Trash2 className="h-3.5 w-3.5" />
              حذف
            </button>
          </div>
        </div>
        {message ? <p role="status" className="mt-2 text-[13.5px] text-slate-400">{message.text}</p> : null}
      </section>
    );
  }

  /* ------------------------- البطاقة الزرقاء ------------------------- */
  return (
    <section
      ref={root}
      id="experiential-key"
      aria-labelledby="experiential-key-title"
      className="scroll-mt-28 rounded-2xl border-2 border-brand/40 bg-sheet p-5 sm:p-6"
    >
      <style>{CSS}</style>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand text-sheet">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id="experiential-key-title" className="font-display text-[1.45rem] font-bold leading-snug text-white">
              استخدم مفتاح Experiential Labs الخاص بك
            </h2>
            <p className="mt-1 max-w-xl text-[14.5px] leading-7 text-slate-400">
              بديل عن مفتاح Gemini: مفتاح واحد من Experiential Labs يشغّل الشرح والترجمة والامتحان.
            </p>
          </div>
        </div>
        <span className="rounded-full border border-brand/30 bg-brand/[0.06] px-3 py-1 text-[13px] font-medium text-brand-soft">
          مزوّد بديل
        </span>
      </div>

      {hasOtherKey ? (
        <p className="mt-4 rounded-lg border border-brand/25 bg-brand/[0.05] px-3 py-2 text-[13.5px] leading-6 text-slate-300">
          مفتاحك الحالي من مزوّد آخر. حفظ مفتاح Experiential Labs هنا يستبدله ويصبح هو المستخدم.
        </p>
      ) : null}

      <ol className="mt-5 grid gap-3 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex gap-3 rounded-xl border border-white/10 bg-paper/60 p-3.5">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand text-[13px] font-bold text-sheet">
              {index + 1}
            </span>
            <div>
              <p className="text-[14.5px] font-semibold text-white">{step.title}</p>
              <p className="mt-0.5 text-[13.5px] leading-6 text-slate-400">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <a
        href={SIGNUP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonStyles("primary", "md", "mt-4 w-full sm:w-auto")}
      >
        افتح Experiential Labs واحصل على المفتاح
        <ExternalLink className="h-4 w-4" aria-hidden="true" />
      </a>

      <div className="mt-5">
        <label htmlFor="experiential-key-input" className="mb-1.5 block text-[14px] font-medium text-white">
          الصق المفتاح هنا
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div dir="ltr" className="relative flex-1">
            <input
              ref={input}
              id="experiential-key-input"
              dir="ltr"
              type={visible ? "text" : "password"}
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
                setMessage(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") void save();
              }}
              placeholder="الصق مفتاح Experiential Labs هنا"
              autoComplete="off"
              spellCheck={false}
              className="focus-ring w-full rounded-lg border border-white/20 bg-sheet py-2.5 pe-10 ps-3 font-mono text-[15px] text-white placeholder:text-slate-600"
            />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? "إخفاء المفتاح" : "إظهار المفتاح"}
              className="focus-ring absolute end-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-500 hover:text-white"
            >
              {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <button type="button" onClick={() => void paste()} className={buttonStyles("secondary", "md")}>
            <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
            لصق
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={!clean || busy}
            className={buttonStyles("primary", "md")}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {busy ? "نتحقق من المفتاح…" : "حفظ وتجربة المفتاح"}
          </button>
        </div>

        <p aria-live="polite" className="mt-2 min-h-[1.5rem] text-[13.5px] leading-6">
          {message ? (
            <span className={message.tone === "error" ? "text-pen-dark" : "text-slate-400"}>{message.text}</span>
          ) : clean && !looksValid ? (
            <span className="text-slate-500">المفتاح قصير. انسخه كاملًا من Experiential Labs.</span>
          ) : null}
        </p>

        <details className="mt-1 text-[13.5px] text-slate-400">
          <summary className="focus-ring inline-block cursor-pointer rounded px-1 hover:text-white">خيارات متقدمة</summary>
          <input
            dir="ltr"
            type="text"
            value={model}
            onChange={(event) => setModel(event.target.value)}
            placeholder="اسم الموديل (اختياري) مثل deepseek-v4.1-flash-1017"
            autoComplete="off"
            spellCheck={false}
            aria-label="اسم الموديل"
            className="focus-ring mt-2 w-full max-w-md rounded-lg border border-white/20 bg-sheet px-3 py-2 font-mono text-[14px] text-white placeholder:text-slate-600"
          />
        </details>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-white/20 pt-3">
        <p className="text-[13px] leading-6 text-slate-500">
          يُحفظ المفتاح في متصفحك فقط، ولا يصل إلى خوادمنا ولا نراه.
        </p>
        {editing && hasExperientialKey ? (
          <button
            type="button"
            onClick={() => {
              setEditing(false);
              setValue("");
              setMessage(null);
            }}
            className={buttonStyles("ghost", "sm")}
          >
            إلغاء
          </button>
        ) : null}
      </div>
    </section>
  );
}
