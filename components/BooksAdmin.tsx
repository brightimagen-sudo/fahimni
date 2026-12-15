"use client";
import { useCallback, useEffect, useState } from "react";
import { UNIVERSITIES } from "@/lib/universities";
import { buttonStyles, inputStyles } from "@/lib/ui";
import { compressForUpload } from "@/lib/compress";
import { ACCEPT_ATTR, fileKind } from "@/lib/extract";
import { formatFileSize } from "@/lib/utils";

const api = async (body?: object) => {
  const r = await fetch("/api/admin/books", body ? { method: "POST", body: JSON.stringify(body) } : { cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "فشلت العملية. تأكد أنك شغّلت ملفات SQL (supabase_upgrade_v2.sql).");
  return d;
};

const extOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "pdf";
const FIELDS = [["title", "العنوان"], ["course", "المادة"], ["college", "الكلية"]] as const;

function BookRow({ book, pending, onDone, onError }: { book: any; pending?: boolean; onDone: () => void; onError: (m: string) => void }) {
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState({ title: book.title, university: book.university, college: book.college, course: book.course });
  const run = (body: object) => api({ id: book.id, ...body }).then(() => { setEdit(false); onDone(); }).catch((e) => onError(e.message));
  const view = () => api({ action: "view", id: book.id }).then((d) => window.open(d.url, "_blank", "noopener")).catch((e) => onError(e.message));
  return (
    <div className="border-t border-white/10 py-3 text-sm text-white">
      {edit ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <select className={inputStyles} value={draft.university} onChange={(e) => setDraft({ ...draft, university: e.target.value })}>
            {[...new Set([draft.university, ...UNIVERSITIES])].map((u) => <option key={u}>{u}</option>)}
          </select>
          {FIELDS.map(([k, label]) => (
            <input key={k} className={inputStyles} aria-label={label} placeholder={label} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
          ))}
          <div className="flex gap-2 sm:col-span-2">
            <button type="button" className={buttonStyles("primary", "sm")} onClick={() => void run({ action: pending ? "approve" : "update", ...draft })}>{pending ? "اعتماد بهذه البيانات" : "حفظ"}</button>
            <button type="button" className={buttonStyles("ghost", "sm")} onClick={() => setEdit(false)}>إلغاء</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            {book.title}
            <span className="block text-slate-400">{book.course}، {book.college}، {book.university}</span>
            {pending && (book.submitter_note || book.size_bytes) ? (
              <span className="block text-[12.5px] text-slate-400">
                {book.submitter_note ? `ملاحظة الطالب: ${book.submitter_note} · ` : ""}{book.size_bytes ? formatFileSize(book.size_bytes) : ""}
              </span>
            ) : null}
          </span>
          <span className="flex flex-wrap gap-1.5">
            <button type="button" className={buttonStyles("secondary", "sm")} onClick={() => void view()}>معاينة</button>
            {pending ? (
              <>
                <button type="button" className={buttonStyles("primary", "sm")} onClick={() => void run({ action: "approve" })}>اعتماد</button>
                <button type="button" className={buttonStyles("secondary", "sm")} onClick={() => setEdit(true)}>تعديل ثم اعتماد</button>
                <button type="button" className={buttonStyles("danger", "sm")} onClick={() => { const reason = window.prompt("سبب الرفض (اختياري)") ; if (reason !== null) void run({ action: "reject", reason }); }}>رفض</button>
              </>
            ) : (
              <>
                <button type="button" className={buttonStyles("secondary", "sm")} onClick={() => setEdit(true)}>تعديل</button>
                <button type="button" className={buttonStyles("danger", "sm")} onClick={() => window.confirm(`حذف ${book.title}؟`) && void run({ action: "delete" })}>حذف</button>
              </>
            )}
          </span>
        </div>
      )}
    </div>
  );
}

export function BooksAdmin() {
  const [books, setBooks] = useState<any[]>([]);
  const [f, setF] = useState({ title: "", university: UNIVERSITIES[0], college: "كلية تكنولوجيا المعلومات", course: "" });
  const [files, setFiles] = useState<File[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [compress, setCompress] = useState(true);
  const load = useCallback(() => api().then((d) => setBooks(d.books ?? [])).catch((e) => setMsg(e.message)), []);
  useEffect(() => { void load(); }, [load]);

  const upload = async (original: File, meta: { course: string; title: string }) => {
    let file = original;
    if (compress) {
      const r = await compressForUpload(original, setMsg);
      file = r.file;
      if (r.changed) setMsg(`ضُغط ${original.name}: ${formatFileSize(r.before)} ← ${formatFileSize(r.after)}`);
    }
    const { path, url } = await api({ action: "sign", ext: extOf(file.name) });
    const up = await fetch(url, { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
    if (!up.ok) throw new Error(`تعذّر رفع ${original.name}`);
    await api({ action: "add", ...f, ...meta, path });
  };

  // اسم المادة من اسم المجلد الفرعي، والمرفوع سابقًا يُتخطّى فيمكن إعادة المحاولة
  const addFolder = async (list: File[]) => {
    const done = new Set(books.filter((b) => b.university === f.university).map((b) => `${b.course}/${b.title}`));
    const supported = list.filter((x) => fileKind(x));
    const failed: string[] = [];
    let added = 0;
    setBusy(true);
    for (const [i, file] of supported.entries()) {
      const parts = file.webkitRelativePath.split("/");
      const nested = parts.length > 2;
      const course = parts[nested ? 1 : 0].trim().slice(0, 200);
      const title = parts.slice(nested ? 2 : 1).join(" - ").replace(/\.\w+$/, "").trim().slice(0, 200);
      if (done.has(`${course}/${title}`)) continue;
      setMsg(`جارٍ رفع ${i + 1} من ${supported.length}: ${course}`);
      try { await upload(file, { course, title }); added++; } catch { failed.push(file.name); }
    }
    setMsg(`تمت إضافة ${added}. فشل ${failed.length}. ملفات غير مدعومة متخطّاة: ${list.length - supported.length}. ${failed.slice(0, 5).join("، ")}`);
    setBusy(false);
    void load();
  };

  const add = async () => {
    if (!files.length || !f.course.trim()) return setMsg("اختر ملفات واكتب اسم المادة.");
    setBusy(true);
    try {
      for (const [i, file] of files.entries()) {
        setMsg(`جارٍ رفع ${i + 1} من ${files.length}`);
        await upload(file, { course: f.course, title: (files.length === 1 && f.title) || file.name.replace(/\.\w+$/, "") });
      }
      setMsg("تمت الإضافة."); setFiles([]);
    } catch (e: any) { setMsg(e.message); }
    setBusy(false); void load();
  };

  const pending = books.filter((b) => b.status === "pending");
  const approved = books.filter((b) => (b.status ?? "approved") === "approved");
  const onError = (m: string) => setMsg(m);

  return (
    <>
      <section className="mb-5 rounded-xl border border-white/10 bg-sheet p-4">
        <h2 className="mb-1 font-medium text-white">بانتظار الموافقة ({pending.length})</h2>
        <p className="mb-2 text-[13px] text-slate-400">كتب رفعها الطلاب. عاينها ثم اعتمدها لتظهر للجميع، أو ارفضها.</p>
        {pending.length === 0 ? <p className="text-sm text-slate-400">لا توجد كتب بانتظار المراجعة.</p> : null}
        {pending.map((b) => <BookRow key={b.id} book={b} pending onDone={load} onError={onError} />)}
      </section>

      <section className="mb-5 rounded-xl border border-white/10 bg-sheet p-4">
        <h2 className="mb-3 font-medium text-white">إضافة كتب ({approved.length})</h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <select className={inputStyles} value={f.university} onChange={(e) => setF({ ...f, university: e.target.value })}>
            {UNIVERSITIES.map((u) => <option key={u}>{u}</option>)}
          </select>
          {(["college", "course", "title"] as const).map((k) => (
            <input key={k} className={inputStyles} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}
              placeholder={{ college: "الكلية", course: "المادة", title: "العنوان (لملف واحد، اختياري)" }[k]} />
          ))}
          <input key={busy ? "b" : files.length} type="file" accept={ACCEPT_ATTR} multiple className={inputStyles} onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-slate-400">
          <input type="checkbox" checked={compress} onChange={(e) => setCompress(e.target.checked)} className="h-4 w-4 accent-[#2F43D8]" />
          ضغط ذكي قبل الرفع (يُطبَّق فقط إذا صغّر الملف فعلًا)
        </label>
        <button type="button" disabled={busy} onClick={() => void add()} className={buttonStyles("primary", "md", "mt-3")}>رفع وإضافة</button>
        <label className="mt-3 block text-sm text-slate-400">
          أو ارفع مجلد المكتبة كاملًا (كل مجلد فرعي = مادة):
          <input type="file" multiple disabled={busy} {...{ webkitdirectory: "" }} className={inputStyles}
            onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ""; if (list.length) void addFolder(list); }} />
        </label>
        <p role="status" className="mt-2 text-sm text-slate-400">{msg}</p>
        {approved.map((b) => <BookRow key={b.id} book={b} onDone={load} onError={onError} />)}
      </section>
    </>
  );
}
