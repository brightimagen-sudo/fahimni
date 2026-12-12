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
  const get = async (q = "") => {
    const r = await fetch(`/api/materials${q}`, { cache: "no-store", headers: accessHeaders() });
    if (!r.ok) throw new Error("تعذّر تحميل المواد. حدّث الصفحة.");
    return r.json();
  };
  useEffect(() => { get().then((d) => setBooks(d.books)).catch((e) => setError(e.message)); }, []);
  const mine = books.filter((b) => b.university === uni);
  const shown = mine.filter((b) => !course || b.course === course);
  return (
    <section id="materials" className="mx-auto w-full max-w-5xl px-4 py-8">
      <h2 className="mb-3 text-xl font-semibold text-white">مواد الجامعات</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        <select aria-label="الجامعة" className={inputStyles} value={uni} onChange={(e) => { setUni(e.target.value); setCourse(""); }}>
          {UNIVERSITIES.map((u) => <option key={u}>{u}</option>)}
        </select>
        <select aria-label="المادة" className={inputStyles} value={course} onChange={(e) => setCourse(e.target.value)}>
          <option value="">كل المواد</option>
          {[...new Set(mine.map((b) => b.course))].map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      {error || !shown.length ? <p className="py-4 text-slate-400">{error || "لا توجد كتب لهذه الجامعة بعد."}</p> : null}
      {shown.map((b) => (
        <button key={b.id} type="button" className="focus-ring mt-2 block w-full rounded-lg border border-white/10 bg-sheet p-3 text-start text-white hover:border-brand"
          onClick={() => get(`?id=${b.id}`).then((d) => window.location.assign(d.url)).catch((e) => setError(e.message))}>
          {b.title}<span className="block text-sm text-slate-400">{b.course}، {b.college}</span>
        </button>
      ))}
    </section>
  );
}
