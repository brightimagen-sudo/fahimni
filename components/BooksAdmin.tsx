"use client";
import { useCallback, useEffect, useState } from "react";
import { UNIVERSITIES } from "@/lib/universities";
import { buttonStyles, inputStyles } from "@/lib/ui";

const api = async (body?: object) => {
  const r = await fetch("/api/admin/books", body ? { method: "POST", body: JSON.stringify(body) } : { cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "فشلت العملية. تأكد أنك شغّلت supabase_upgrade.sql");
  return d;
};

export function BooksAdmin() {
  const [books, setBooks] = useState<any[]>([]);
  const [f, setF] = useState({ title: "", university: UNIVERSITIES[0], college: "كلية تكنولوجيا المعلومات", course: "" });
  const [files, setFiles] = useState<File[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api().then((d) => setBooks(d.books ?? [])).catch((e) => setMsg(e.message)), []);
  useEffect(() => { void load(); }, [load]);

  const add = async () => {
    if (!files.length || !f.course.trim()) return setMsg("اختر ملفات PDF واكتب اسم المادة.");
    setBusy(true);
    try {
      for (const [i, file] of files.entries()) {
        setMsg(`جارٍ رفع ${i + 1} من ${files.length}`);
        const { path, url } = await api({ action: "sign" });
        const up = await fetch(url, { method: "PUT", headers: { "Content-Type": "application/pdf" }, body: file });
        if (!up.ok) throw new Error(`تعذّر رفع ${file.name}`);
        await api({ action: "add", ...f, path, title: (files.length === 1 && f.title) || file.name.replace(/\.pdf$/i, "") });
      }
      setMsg("تمت الإضافة."); setFiles([]);
    } catch (e: any) { setMsg(e.message); }
    setBusy(false); void load();
  };

  return (
    <section className="mb-5 rounded-xl border border-white/10 bg-sheet p-4">
      <h2 className="mb-3 font-medium text-white">إضافة كتب ({books.length})</h2>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <select className={inputStyles} value={f.university} onChange={(e) => setF({ ...f, university: e.target.value })}>
          {UNIVERSITIES.map((u) => <option key={u}>{u}</option>)}
        </select>
        {(["college", "course", "title"] as const).map((k) => (
          <input key={k} className={inputStyles} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}
            placeholder={{ college: "الكلية", course: "المادة", title: "العنوان (لملف واحد، اختياري)" }[k]} />
        ))}
        <input key={busy ? "b" : files.length} type="file" accept="application/pdf" multiple className={inputStyles} onChange={(e) => setFiles([...(e.target.files ?? [])])} />
      </div>
      <button type="button" disabled={busy} onClick={() => void add()} className={buttonStyles("primary", "md", "mt-3")}>رفع وإضافة</button>
      <p role="status" className="mt-2 text-sm text-slate-400">{msg}</p>
      {books.map((b) => (
        <div key={b.id} className="flex items-center justify-between gap-2 border-t border-white/10 py-2 text-sm text-white">
          <span>{b.title}<span className="block text-slate-400">{b.course}، {b.university}</span></span>
          <button type="button" className={buttonStyles("danger", "sm")} onClick={() => window.confirm(`حذف ${b.title}؟`) && void api({ action: "delete", id: b.id }).then(load).catch((e) => setMsg(e.message))}>حذف</button>
        </div>
      ))}
    </section>
  );
}
