"use client";
import { useState } from "react";
import { Loader2, UploadCloud } from "lucide-react";
import { UNIVERSITIES } from "@/lib/universities";
import { buttonStyles, inputStyles } from "@/lib/ui";
import { compressForUpload } from "@/lib/compress";
import { ACCEPT_ATTR, fileKind, SUPPORTED_LABEL } from "@/lib/extract";
import { accessHeaders } from "@/lib/userKey";
import { formatFileSize } from "@/lib/utils";

const MAX_BYTES = 50 * 1024 * 1024;

async function post(body: object) {
  const r = await fetch("/api/materials/submit", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...accessHeaders() },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "تعذّر إرسال الكتاب. أعد المحاولة.");
  return d;
}

/** الطالب يقترح كتابًا للمكتبة؛ يبقى مخفيًا حتى يعتمده الأدمن. */
export function BookSubmit({ defaultUniversity }: { defaultUniversity: string }) {
  const [f, setF] = useState({ title: "", university: defaultUniversity, college: "", course: "", note: "" });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const submit = async () => {
    if (!file) return setMsg({ text: "اختر الملف أولًا.", ok: false });
    if (!fileKind(file)) return setMsg({ text: `الصيغة غير مدعومة. المدعوم: ${SUPPORTED_LABEL}.`, ok: false });
    if (!f.title.trim() || !f.college.trim() || !f.course.trim()) return setMsg({ text: "اكتب العنوان والكلية والمادة.", ok: false });
    setBusy(true);
    setMsg(null);
    try {
      const result = await compressForUpload(file, (text) => setMsg({ text, ok: true }));
      const upload = result.file;
      if (upload.size > MAX_BYTES) throw new Error("الحجم أكبر من 50 ميجابايت حتى بعد الضغط. قسّم الملف.");
      const ext = upload.name.split(".").pop()?.toLowerCase() ?? "pdf";
      setMsg({ text: result.changed ? `ضُغط الملف من ${formatFileSize(result.before)} إلى ${formatFileSize(result.after)}. نرفعه الآن…` : "نرفع الملف…", ok: true });
      const { path, url } = await post({ action: "sign", ext, size: upload.size });
      const put = await fetch(url, { method: "PUT", headers: { "Content-Type": upload.type || "application/octet-stream" }, body: upload });
      if (!put.ok) throw new Error("تعذّر رفع الملف. أعد المحاولة.");
      await post({ action: "add", path, originalName: file.name, size: upload.size, ...f });
      setMsg({ text: "وصلنا كتابك. سيظهر في المكتبة بعد مراجعته واعتماده.", ok: true });
      setFile(null);
      setF({ ...f, title: "", course: "", note: "" });
    } catch (error) {
      setMsg({ text: error instanceof Error ? error.message : "حدث خطأ. أعد المحاولة.", ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="mt-6 rounded-xl border border-white/10 bg-sheet p-4">
      <summary className="focus-ring flex cursor-pointer items-center gap-2 text-[15px] font-medium text-white">
        <UploadCloud className="h-4 w-4 text-brand" />
        عندك كتاب أو ملخص مو موجود؟ ارفعه للمكتبة
      </summary>
      <p className="mt-2 text-[13.5px] leading-7 text-slate-400">
        نراجع الملف قبل نشره للجميع. الصيغ المدعومة: {SUPPORTED_LABEL} (الممسوح ضوئيًا مقبول).
      </p>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <select aria-label="الجامعة" className={inputStyles} value={f.university} onChange={(e) => setF({ ...f, university: e.target.value })}>
          {UNIVERSITIES.map((u) => <option key={u}>{u}</option>)}
        </select>
        <input aria-label="الكلية" className={inputStyles} placeholder="الكلية" value={f.college} onChange={(e) => setF({ ...f, college: e.target.value })} />
        <input aria-label="المادة" className={inputStyles} placeholder="المادة" value={f.course} onChange={(e) => setF({ ...f, course: e.target.value })} />
        <input aria-label="عنوان الكتاب" className={inputStyles} placeholder="عنوان الكتاب" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <input aria-label="ملاحظة" className={`${inputStyles} sm:col-span-2`} placeholder="ملاحظة للمراجع (اختياري)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
        <input key={file ? "f" : "n"} aria-label="الملف" type="file" accept={ACCEPT_ATTR} className={`${inputStyles} sm:col-span-2`} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </div>
      <button type="button" disabled={busy} onClick={() => void submit()} className={buttonStyles("primary", "md", "mt-3")}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        إرسال للمراجعة
      </button>
      {msg ? <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-[13.5px] leading-6 ${msg.ok ? "text-slate-400" : "text-pen-dark"}`}>{msg.text}</p> : null}
    </details>
  );
}
