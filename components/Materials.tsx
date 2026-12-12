"use client";
import { useEffect, useState } from "react";
import { UNIVERSITIES } from "@/lib/universities";
import { inputStyles } from "@/lib/ui";
import { accessHeaders } from "@/lib/userKey";

export function Materials() {
  const [books, setBooks] = useState<any[]>([]);
  const [uni, setUni] = useState(UNIVERSITIES[0]);
  const [course, setCourse] = useState("");
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const get = async (q = "") => {
    const r = await fetch(`/api/materials${q}`, { cache: "no-store", headers: accessHeaders() });
    if (!r.ok) throw new Error("تعذّر تحميل المواد. حدّث الصفحة.");
    return r.json();
  };
  useEffect(() => { get().then((d) => setBooks(d.books)).catch((e) => setError(e.message)).finally(() => setLoading(false)); }, []);
  const mine = books.filter((b) => b.university === uni);
  const shown = mine.filter((b) => (!course || b.course === course) && b.title.toLowerCase().includes(query.trim().toLowerCase()));
  const courses = [...new Set(shown.map((b) => b.course))];
  return (
    <section id="top" className="mx-auto w-full max-w-6xl scroll-mt-28 px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="font-display text-[2.3rem] font-bold leading-[1.5] text-white sm:text-[3rem]">مواد جامعتك في مكان واحد</h1>
      <p className="mb-6 text-slate-400">اختر الجامعة والمادة، وافتح الكتاب مباشرة.</p>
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
      {loading ? <p className="pt-4 text-slate-400">جارٍ تحميل المواد…</p> : null}
      {!loading && !error && !shown.length ? <p className="pt-4 text-slate-400">{mine.length ? "لا توجد نتائج مطابقة." : "لا توجد كتب لهذه الجامعة بعد."}</p> : null}
      {courses.map((c) => (
        <div key={c} className="mt-7">
          <h2 className="mb-3 text-lg font-semibold text-white"><span className="hl">{c}</span></h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shown.filter((b) => b.course === c).map((b) => (
              <button key={b.id} type="button" className="focus-ring rounded-xl border border-white/10 bg-sheet p-4 text-start text-white transition-colors hover:border-brand"
                onClick={() => get(`?id=${b.id}`).then((d) => window.location.assign(d.url)).catch((e) => setError(e.message))}>
                <span className="block font-medium">{b.title}</span>
                <span className="mt-1 block text-sm text-slate-400">{b.college}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
