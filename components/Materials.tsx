"use client";
import { useEffect, useState } from "react";
import { UNIVERSITIES } from "@/lib/universities";
import { buttonStyles, inputStyles } from "@/lib/ui";
import { accessHeaders } from "@/lib/userKey";
import { BookSubmit } from "@/components/BookSubmit";

const NEW_DAYS = 14;
const isNew = (d?: string) => !!d && Date.now() - new Date(d).getTime() < NEW_DAYS * 86_400_000;

export function Materials() {
  const [books, setBooks] = useState<any[]>([]);
  const [uni, setUni] = useState(UNIVERSITIES[0]);
  const [course, setCourse] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const get = async (q = "") => {
    const r = await fetch(`/api/materials${q}`, { cache: "no-store", headers: accessHeaders() });
    if (!r.ok) throw new Error("تعذّر تحميل المواد. حدّث الصفحة.");
    return r.json();
  };
  useEffect(() => { get().then((d) => setBooks(d.books)).catch((e) => setError(e.message)).finally(() => setLoading(false)); }, []);
  // يجلب الكتاب ويفتحه في المساعد: شرح، ترجمة، امتحان، ومحادثة (ويقرأ الممسوح ضوئيًا بـ OCR)
  const openHere = async (b: any) => {
    setOpening(b.id);
    setError("");
    setNote("");
    try {
      const d = await get(`?id=${b.id}`);
      const response = await fetch(d.url);
      if (!response.ok) throw new Error("تعذّر تحميل الكتاب. أعد المحاولة.");
      const file = new File([await response.blob()], d.name ?? `${b.title}.${b.ext ?? "pdf"}`);
      window.dispatchEvent(new CustomEvent("fahimni:open-file", { detail: { file } }));
      setNote("فتحنا الكتاب في أعلى الصفحة. اختر الصفحات ونوع الشرح ثم ابدأ.");
    } catch (e: any) {
      setError(e.message ?? "تعذّر فتح الكتاب.");
    } finally {
      setOpening(null);
    }
  };
  const mine = books.filter((b) => b.university === uni);
  const shown = mine.filter((b) => (!course || b.course === course) && b.title.toLowerCase().includes(query.trim().toLowerCase()));
  const courses = [...new Set(shown.map((b) => b.course))];
  return (
    <section id="materials" className="scroll-mt-20 border-t border-white/[0.12]">
    <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <h2 className="font-display text-balance text-[2.2rem] font-bold leading-[1.45] text-white sm:text-[2.8rem]">كتب جامعتك</h2>
      <p className="mb-6 mt-1 text-[15px] leading-8 text-slate-400">اختر الجامعة والمادة، ثم افتح الكتاب.</p>
      <div className="grid gap-2 rounded-xl border border-white/10 bg-sheet p-3 sm:grid-cols-3">
        <select aria-label="الجامعة" className={inputStyles} value={uni} onChange={(e) => { setUni(e.target.value); setCourse(""); }}>
          {UNIVERSITIES.map((u) => <option key={u}>{u}</option>)}
        </select>
        <select aria-label="المادة" className={inputStyles} value={course} onChange={(e) => setCourse(e.target.value)}>
          <option value="">كل المواد</option>
          {[...new Set(mine.map((b) => b.course))].map((c) => <option key={c}>{c}</option>)}
        </select>
        <input aria-label="بحث" className={inputStyles} placeholder="ابحث باسم الكتاب" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {error ? <p role="alert" className="pt-4 text-pen-dark">{error}</p> : null}
      {note ? <p role="status" className="pt-4 text-slate-400">{note}</p> : null}
      {loading ? <p className="pt-4 text-slate-400">جارٍ تحميل المواد…</p> : null}
      {!loading && !error && !shown.length ? <p className="pt-4 text-slate-400">{mine.length ? "لا توجد نتائج مطابقة." : "لا توجد كتب لهذه الجامعة بعد."}</p> : null}
      {courses.map((c) => (
        <div key={c} className="mt-7">
          <h2 className="mb-3 text-lg font-semibold text-white"><span className="hl">{c}</span></h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shown.filter((b) => b.course === c).map((b) => (
              <div key={b.id} className="rounded-xl border border-white/10 bg-sheet p-4 text-white transition-colors hover:border-brand">
                <span className="block font-medium">
                  {b.title}
                  {isNew(b.created_at) ? <span className="ms-2 rounded-full bg-marker-soft px-2 py-0.5 text-[12px] font-normal text-slate-100">جديد</span> : null}
                </span>
                <span className="mt-1 block text-sm text-slate-400">{b.college}</span>
                <span className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={opening === b.id} className={buttonStyles("primary", "sm")} onClick={() => void openHere(b)}>
                    {opening === b.id ? "نفتح الكتاب…" : "اشرحه لي هنا"}
                  </button>
                  <button type="button" className={buttonStyles("secondary", "sm")} onClick={() => get(`?id=${b.id}`).then((d) => window.location.assign(d.url)).catch((e) => setError(e.message))}>
                    الملف الأصلي
                  </button>
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
      <BookSubmit defaultUniversity={uni} />
    </div>
    </section>
  );
}
