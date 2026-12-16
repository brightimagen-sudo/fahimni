"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

interface ApiKeyPanelProps {
  /** صحيح إذا كان صاحب الموقع قد ضبط مفتاحًا على الخادم (فيصبح مفتاح الطالب اختياريًا). */
  serverConfigured: boolean;
  onKeyChange?: (hasKey: boolean) => void;
}

const KEY_EVENT = "fahimni:key-changed";
const NEED_KEY_EVENT = "fahimni:need-key";
const STUDIO_URL = "https://aistudio.google.com/apikey";

/** يتحقق من المفتاح عند Google قبل حفظه. "unknown" = تعذّر الفحص (إنترنت/حظر) فنحفظه دون منع. */
async function testKey(key: string): Promise<"ok" | "invalid" | "unknown"> {
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", {
      headers: { "x-goog-api-key": key },
    });
    if (response.ok) return "ok";
    if (response.status === 400 || response.status === 401 || response.status === 403) return "invalid";
    return "unknown";
  } catch {
    return "unknown";
  }
}

const STEPS = [
  { title: "افتح Google AI Studio", body: "سجّل الدخول بحساب Google الخاص بك. الخدمة مجانية." },
  { title: "أنشئ المفتاح وانسخه", body: "اضغط «Create API key» ثم انسخ المفتاح كاملًا (يبدأ بـ AIza أو AQ.)." },
  { title: "الصقه هنا واحفظ", body: "اضغط «لصق» أو الصقه يدويًا في الخانة أدناه، ثم «حفظ وتجربة المفتاح»." },
];

const CSS = `
@keyframes fh-ring { 0% { box-shadow: 0 0 0 0 rgb(var(--mark) / .65); } 70%,100% { box-shadow: 0 0 0 16px rgb(var(--mark) / 0); } }
@keyframes fh-key { 0%,55%,100% { transform: rotate(0); } 62% { transform: rotate(-16deg); } 70% { transform: rotate(14deg); } 78% { transform: rotate(-10deg); } 86% { transform: rotate(6deg); } }
@keyframes fh-shake { 0%,100% { transform: translateX(0); } 20% { transform: translateX(-9px); } 40% { transform: translateX(8px); } 60% { transform: translateX(-6px); } 80% { transform: translateX(4px); } }
@keyframes fh-pop { 0% { transform: scale(.96); } 50% { transform: scale(1.025); } 100% { transform: scale(1); } }
@keyframes fh-nudge { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
@keyframes fh-glow { 0%,100% { box-shadow: 0 0 0 2px rgb(var(--mark) / .9), 0 0 10px 2px rgb(var(--mark) / .55); } 50% { box-shadow: 0 0 0 3px rgb(var(--mark)), 0 0 28px 9px rgb(var(--mark) / .75); } }
.fh-glow { animation: fh-glow 1.8s ease-in-out infinite; border-radius: .5rem; }
.fh-need { animation: fh-ring 2.2s ease-out infinite; }
.fh-key-icon { animation: fh-key 3.2s ease-in-out infinite; transform-origin: 70% 30%; }
.fh-shake { animation: fh-shake .6s ease-in-out; }
.fh-pop { animation: fh-pop .5s ease-out; }
.fh-nudge { animation: fh-nudge 1.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .fh-glow { animation: none; box-shadow: 0 0 0 3px rgb(var(--mark)), 0 0 18px 4px rgb(var(--mark) / .6); } .fh-need, .fh-key-icon, .fh-shake, .fh-pop, .fh-nudge { animation: none !important; } }
`;

export function ApiKeyPanel({ serverConfigured, onKeyChange }: ApiKeyPanelProps) {
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState<UserAiSettings>(EMPTY_USER_AI);
  const [value, setValue] = useState("");
  const [model, setModel] = useState("");
  const [visible, setVisible] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "error" | "info" } | null>(null);
  const [popped, setPopped] = useState(false);
  const [shaking, setShaking] = useState(false);
  const root = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const current = loadUserAi();
    setSaved(current);
    setModel(current.model);
    onKeyChange?.(Boolean(current.apiKey));
    setLoaded(true);
  }, [onKeyChange]);

  // مزامنة الحالة لما يحفظ الطالب مفتاحًا من البطاقة الثانية (Experiential Labs)
  useEffect(() => {
    const sync = () => {
      const current = loadUserAi();
      setSaved(current);
      if (!editing) setModel(current.model);
    };
    window.addEventListener(KEY_EVENT, sync);
    return () => window.removeEventListener(KEY_EVENT, sync);
  }, [editing]);

  // الطالب حاول البدء بدون مفتاح: نصعد إلى هنا ونهز البطاقة
  const needKey = useCallback(() => {
    setEditing(true);
    root.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setShaking(false);
    window.setTimeout(() => setShaking(true), 30);
    window.setTimeout(() => {
      setShaking(false);
      input.current?.focus({ preventScroll: true });
    }, 700);
  }, []);

  useEffect(() => {
    window.addEventListener(NEED_KEY_EVENT, needKey);
    return () => window.removeEventListener(NEED_KEY_EVENT, needKey);
  }, [needKey]);

  if (!loaded) return null;

  const hasGeminiKey = Boolean(saved.apiKey) && saved.provider === "gemini";
  const hasOtherKey = Boolean(saved.apiKey) && saved.provider !== "gemini";
  const required = !serverConfigured && !hasGeminiKey && !hasOtherKey;
  const clean = value.replace(/\s+/g, "");
  const looksValid = /^[\w.-]{20,}$/.test(clean);

  const announce = () => window.dispatchEvent(new Event(KEY_EVENT));

  const paste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).replace(/\s+/g, "");
      if (text) {
        setValue(text);
        setMessage(null);
      } else {
        setMessage({ text: "الحافظة فارغة. انسخ المفتاح من Google AI Studio أولًا.", tone: "error" });
      }
    } catch {
      setMessage({ text: "المتصفح لم يسمح بالوصول للحافظة. الصق المفتاح يدويًا (Ctrl+V).", tone: "info" });
      input.current?.focus();
    }
  };

  const save = async () => {
    if (!clean) return;
    if (!/^[\w.-]{20,}$/.test(clean)) {
      setMessage({ text: "المفتاح قصير أو فيه رموز غير صحيحة. انسخه كاملًا من Google AI Studio بدون مسافات.", tone: "error" });
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await testKey(clean);
    setBusy(false);
    if (result === "invalid") {
      setMessage({ text: "رفضت Google هذا المفتاح. تأكد أنك نسخته كاملًا، أو أنشئ مفتاحًا جديدًا.", tone: "error" });
      return;
    }
    const next: UserAiSettings = { apiKey: clean, provider: "gemini", model: model.trim(), reasoning: "" };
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
    setEditing(!serverConfigured);
    setMessage(null);
    onKeyChange?.(false);
    announce();
  };

  /* ------------------------- المفتاح جاهز: شريط مختصر ------------------------- */
  if ((hasGeminiKey || serverConfigured) && !editing) {
    return (
      <section ref={root} id="gemini-key" aria-label="مفتاح Gemini" className="scroll-mt-28">
        <style>{CSS}</style>
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-tick/40 bg-sheet px-4 py-3 ${popped ? "fh-pop" : ""}`}
        >
          <p className="flex items-center gap-2 text-[14.5px] text-white">
            <CheckCircle2 className="h-5 w-5 text-tick" aria-hidden="true" />
            {hasGeminiKey
              ? "مفتاح Gemini مفعّل. تقدر تبدأ المذاكرة."
              : hasOtherKey
                ? "تستخدم الآن مفتاح Experiential Labs. مفتاح Gemini اختياري."
                : "الموقع جاهز للاستخدام. مفتاح Gemini الخاص بك اختياري."}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setEditing(true)} className={buttonStyles("secondary", "sm")}>
              {hasGeminiKey ? "تغيير المفتاح" : hasOtherKey ? "استخدام مفتاح Gemini" : "استخدام مفتاحي"}
            </button>
            {hasGeminiKey ? (
              <button type="button" onClick={remove} className={buttonStyles("ghost", "sm")}>
                <Trash2 className="h-3.5 w-3.5" />
                حذف
              </button>
            ) : null}
          </div>
        </div>
        {message ? <p role="status" className="mt-2 text-[13.5px] text-slate-400">{message.text}</p> : null}
      </section>
    );
  }

  /* ------------------------- لا يوجد مفتاح: بطاقة تلفت الانتباه ------------------------- */
  return (
    <section
      ref={root}
      id="gemini-key"
      aria-labelledby="gemini-key-title"
      className={`scroll-mt-28 rounded-2xl border-2 bg-sheet p-5 sm:p-6 ${
        required ? "border-marker fh-need" : "border-white/15"
      } ${shaking ? "fh-shake" : ""}`}
    >
      <style>{CSS}</style>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-marker text-[#111B34]">
            <KeyRound className={`h-5 w-5 ${required ? "fh-key-icon" : ""}`} aria-hidden="true" />
          </span>
          <div>
            <h2 id="gemini-key-title" className="font-display text-[1.45rem] font-bold leading-snug text-white">
              {required ? "فعّل الموقع بمفتاح Gemini المجاني" : "استخدم مفتاح Gemini الخاص بك"}
            </h2>
            <p className="mt-1 max-w-xl text-[14.5px] leading-7 text-slate-400">
              {required
                ? "الشرح والترجمة والامتحان تعمل بالذكاء الاصطناعي من Google، وتحتاج مفتاحًا مجانيًا تحصل عليه في دقيقتين."
                : "الموقع يعمل بدونه، لكن مفتاحك يمنحك حدًا خاصًا بك."}
            </p>
          </div>
        </div>
        {required ? (
          <span className="rounded-full border border-pen/40 bg-pen/10 px-3 py-1 text-[13px] font-medium text-pen-dark">
            مطلوب قبل البدء
          </span>
        ) : null}
      </div>

      {hasOtherKey ? (
        <p className="mt-4 rounded-lg border border-brand/25 bg-brand/[0.05] px-3 py-2 text-[13.5px] leading-6 text-slate-300">
          عندك مفتاح محفوظ من Experiential Labs وهو المستخدم حاليًا. لو حفظت مفتاح Gemini هنا راح يستبدله.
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
        href={STUDIO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={`${buttonStyles("gold", "md", "mt-4 w-full sm:w-auto")} ${required ? "fh-nudge" : ""}`}
      >
        افتح Google AI Studio واحصل على المفتاح
        <ExternalLink className="h-4 w-4" aria-hidden="true" />
      </a>

      <div className="mt-5">
        <label htmlFor="gemini-key-input" className="mb-1.5 block text-[14px] font-medium text-white">
          الصق المفتاح هنا
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div dir="ltr" className={`relative flex-1 ${required && !clean ? "fh-glow" : ""}`}>
            <input
              ref={input}
              id="gemini-key-input"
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
              placeholder="الصق المفتاح هنا (AIza… أو AQ.…)"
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
            <span className="text-slate-500">المفتاح قصير. انسخه كاملًا من Google AI Studio.</span>
          ) : null}
        </p>

        <details className="mt-1 text-[13.5px] text-slate-400">
          <summary className="focus-ring inline-block cursor-pointer rounded px-1 hover:text-white">خيارات متقدمة</summary>
          <input
            dir="ltr"
            type="text"
            value={model}
            onChange={(event) => setModel(event.target.value)}
            placeholder="اسم الموديل (اختياري) مثل gemini-2.5-flash"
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
        {editing && (hasGeminiKey || serverConfigured) ? (
          <button type="button" onClick={() => { setEditing(false); setValue(""); setMessage(null); }} className={buttonStyles("ghost", "sm")}>
            إلغاء
          </button>
        ) : null}
      </div>
    </section>
  );
}
