"use client";
import { useEffect, useState } from "react";
import { CircleHelp, KeyRound, Moon, Palette, Settings2, Sun, X } from "lucide-react";

const THEMES = [
  ["فَهِّمني", "47 67 216", "255 225 77"],
  ["أعماق المحيط", "14 98 130", "168 224 226"],
  ["ظلال الغابة", "45 100 55", "205 232 150"],
  ["شارع الغروب", "184 62 40", "255 204 128"],
  ["مجرة الليل", "96 45 150", "224 204 255"],
];
const STEPS = [
  ["#uploader-card", "١. ارفع محاضرتك هنا ليشرحها المساعد."],
  ["#gemini-key", "٢. إن طُلب منك مفتاح Gemini، خذه من الرابط والصقه هنا."],
  ['select[aria-label="الجامعة"]', "٣. أو اختر جامعتك ثم المادة وافتح كتابك."],
  ["#shelf", "٤. من رف الكتب اسحب كتابًا لتقرأ شرحه وتختبر نفسك."],
  ["#studio-dock", "٥. من هنا الوضع الليلي والألوان وحجم الخط."],
];
const START = { night: false, theme: 0, size: 0, motion: true };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} };
const btn = "focus-ring grid h-11 w-11 place-items-center rounded-full border border-white/20 bg-sheet text-slate-300 shadow-glow transition-colors hover:border-brand hover:text-brand";

export function Studio() {
  const [p, setP] = useState(START);
  const [open, setOpen] = useState(false);
  const [dockOpen, setDockOpen] = useState(false);
  const [step, setStep] = useState(-1);
  const [box, setBox] = useState<DOMRect | null>(null);
  const set = (x: Partial<typeof START>) => { const n = { ...p, ...x }; setP(n); save("fahimni-style", JSON.stringify(n)); };

  useEffect(() => {
    try { setP({ ...START, ...JSON.parse(localStorage.getItem("fahimni-style") ?? "{}") }); } catch {}
    // تبدأ الجولة مرة واحدة، بعد ظهور الموقع (أي بعد بوابة المفتاح)
    const t = window.setInterval(() => {
      let seen = true;
      try { seen = Boolean(localStorage.getItem("fahimni-tour")); } catch {}
      if (seen) return window.clearInterval(t);
      if (document.querySelector(STEPS[0][0])) { window.clearInterval(t); setStep(0); }
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const h = document.documentElement;
    h.classList.toggle("night", p.night);
    h.classList.toggle("calm", !p.motion);
    h.classList.toggle("sz1", p.size === 1);
    h.classList.toggle("sz2", p.size === 2);
    const [, brand, mark] = THEMES[p.theme] ?? THEMES[0];
    h.style.setProperty("--brand", brand);
    h.style.setProperty("--mark", mark);
  }, [p]);

  useEffect(() => {
    if (step < 0) return;
    const el = document.querySelector(STEPS[step][0]);
    if (!el) { setStep(step + 1 < STEPS.length ? step + 1 : -1); return; }
    el.scrollIntoView({ block: el.getBoundingClientRect().height > innerHeight * 0.6 ? "start" : "center" });
    const measure = () => setBox(el.getBoundingClientRect());
    measure();
    const t = window.setInterval(measure, 250);
    return () => window.clearInterval(t);
  }, [step]);

  const end = () => { setStep(-1); save("fahimni-tour", "1"); };

  return (
    <>
      <div id="studio-dock" className="fixed bottom-36 left-3 z-50 flex flex-col gap-2 md:bottom-16">
        <div className={`${dockOpen ? "flex" : "hidden"} flex-col gap-2 md:flex`}>
        <button type="button" className={btn} title="كيف أستخدم الموقع؟" aria-label="كيف أستخدم الموقع؟" onClick={() => setStep(0)}><CircleHelp className="h-5 w-5" aria-hidden="true" /></button>
        <button type="button" className={btn} title="مفتاح Gemini" aria-label="مفتاح Gemini" onClick={() => document.querySelector("#gemini-key")?.scrollIntoView({ block: "center", behavior: "smooth" })}><KeyRound className="h-5 w-5" aria-hidden="true" /></button>
        <button type="button" className={btn} title="الوضع الليلي" aria-label="الوضع الليلي" aria-pressed={p.night} onClick={() => set({ night: !p.night })}>{p.night ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}</button>
        <button type="button" className={btn} title="تخصيص" aria-label="تخصيص" aria-expanded={open} onClick={() => setOpen(!open)}><Palette className="h-5 w-5" aria-hidden="true" /></button>
        </div>
        <button type="button" className={`${btn} md:hidden`} aria-label={dockOpen ? "إغلاق الإعدادات" : "الإعدادات والمساعدة"} aria-expanded={dockOpen} onClick={() => { setDockOpen(!dockOpen); setOpen(false); }}>
          {dockOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Settings2 className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>
      {open ? (
        <div className="fixed bottom-36 left-16 z-50 md:bottom-16 w-64 rounded-2xl border border-white/15 bg-sheet p-4 text-sm text-white shadow-lift">
          <p className="mb-2 font-semibold">اللون</p>
          <div className="flex gap-2">
            {THEMES.map(([name, brand], i) => (
              <button key={name} type="button" title={name} aria-label={name} aria-pressed={p.theme === i} onClick={() => set({ theme: i })}
                className={`focus-ring h-9 w-9 rounded-full border-4 ${p.theme === i ? "border-white" : "border-transparent"}`} style={{ background: `rgb(${brand})` }} />
            ))}
          </div>
          <p className="mb-2 mt-4 font-semibold">حجم الخط</p>
          <div className="flex gap-2">
            {["عادي", "كبير", "أكبر"].map((label, i) => (
              <button key={label} type="button" aria-pressed={p.size === i} onClick={() => set({ size: i })}
                className={`focus-ring flex-1 rounded-lg border py-1.5 ${p.size === i ? "border-brand bg-brand/10 font-semibold" : "border-white/15"}`}>{label}</button>
            ))}
          </div>
          <label className="mt-4 flex items-center justify-between font-semibold">الحركات<input type="checkbox" className="h-5 w-5" checked={p.motion} onChange={(e) => set({ motion: e.target.checked })} /></label>
          <button type="button" className="mt-3 text-slate-400 underline" onClick={() => set(START)}>رجّع الافتراضي</button>
        </div>
      ) : null}
      {step >= 0 && box ? (
        <div role="dialog" aria-label="جولة تعريفية">
          <div className="tour-ring" style={{ top: box.top - 8, left: box.left - 8, width: box.width + 16, height: box.height + 16 }} />
          <div className="fixed inset-x-3 bottom-4 z-[70] mx-auto max-w-md rounded-2xl border border-white/15 bg-sheet p-4 text-white shadow-lift">
            <p className="font-semibold">{STEPS[step][1]}</p>
            <div className="mt-3 flex items-center justify-between">
              <button type="button" className="text-sm text-slate-400 underline" onClick={end}>تخطّي</button>
              <button type="button" className="focus-ring rounded-lg bg-brand px-5 py-2 font-semibold text-[#fff]" onClick={() => (step + 1 < STEPS.length ? setStep(step + 1) : end())}>{step + 1 < STEPS.length ? "التالي" : "فهمت"}</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
