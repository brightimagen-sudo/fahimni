"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { BOOK_ICONS, type BookFile, type BookIcon, type BookMeta } from "@/lib/shelf/types";
import { validateBookFile, validateCategories, type Category } from "@/lib/shelf/validate";
import { buttonStyles, inputStyles } from "@/lib/ui";

interface RemoteBookSummary {
  file: string;
  id: string;
  title: string;
  subject: string;
  categoryId: string;
  hidden: boolean;
  pages: number;
  quizCount: number;
  translations: string[];
  sha: string;
  error?: string;
}

interface Snapshot {
  repo: string;
  branch: string;
  repoUrl: string;
  books: RemoteBookSummary[];
  categories: Category[];
}

interface ApiError extends Error {
  errors?: string[];
  code?: string;
}

interface CommitInfo {
  commitSha: string;
  commitUrl: string;
}

async function libraryApi<T>(body: Record<string, unknown>): Promise<T> {
  const response = await fetch("/api/admin/library", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & {
    error?: string;
    errors?: string[];
    code?: string;
  };
  if (!response.ok) {
    const error = new Error(data.error ?? "فشلت العملية.") as ApiError;
    error.errors = data.errors;
    error.code = data.code;
    throw error;
  }
  return data;
}

const fieldLabel = "mb-1 block text-[12.5px] font-medium text-slate-400";
const smallInput =
  "w-full rounded-md border border-white/20 bg-sheet px-2.5 py-1.5 text-[13.5px] text-slate-100 outline-none focus:border-brand";

function lines(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function emptyBook(categories: Category[]): BookFile {
  return {
    schema: 1,
    meta: {
      id: `book-${Date.now().toString(36)}`,
      title: "كتاب جديد",
      subject: "",
      categoryId: categories[0]?.id ?? "general",
      description: "",
      outcomes: [],
      tags: [],
      color: "#1F3A8A",
      icon: "book",
      addedAt: new Date().toISOString(),
      sourceLang: "ar",
      suggestedQuestions: [],
    },
    overview: "",
    summary: "",
    keyPoints: [],
    pages: [{ pageNumber: 1, text: "" }],
    explanations: [],
    translations: {},
    glossary: [],
    quiz: [],
  };
}

/** تحرير كتاب كامل: بياناته، صفحاته وشروحه، ثم الترجمة/المصطلحات/الاختبار كـ JSON. */
function BookEditor({
  initial,
  originalId,
  categories,
  onCancel,
  onSaved,
}: {
  initial: BookFile;
  originalId: string | null;
  categories: Category[];
  onCancel: () => void;
  onSaved: (message: string, commit: CommitInfo) => void;
}) {
  const [book, setBook] = useState<BookFile>(initial);
  const [outcomes, setOutcomes] = useState((initial.meta.outcomes ?? []).join("\n"));
  const [tags, setTags] = useState((initial.meta.tags ?? []).join(", "));
  const [questions, setQuestions] = useState((initial.meta.suggestedQuestions ?? []).join("\n"));
  const [keyPoints, setKeyPoints] = useState((initial.keyPoints ?? []).join("\n"));
  const [translationsText, setTranslationsText] = useState(
    initial.translations ? JSON.stringify(initial.translations, null, 2) : "",
  );
  const [glossaryText, setGlossaryText] = useState(
    initial.glossary ? JSON.stringify(initial.glossary, null, 2) : "",
  );
  const [quizText, setQuizText] = useState(initial.quiz ? JSON.stringify(initial.quiz, null, 2) : "");
  const [tab, setTab] = useState<"basics" | "pages" | "advanced">("basics");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const setMeta = (patch: Partial<BookMeta>) => setBook((current) => ({ ...current, meta: { ...current.meta, ...patch } }));

  const updatePageText = (pageNumber: number, text: string) =>
    setBook((current) => ({
      ...current,
      pages: current.pages.map((page) => (page.pageNumber === pageNumber ? { ...page, text } : page)),
    }));

  const addPage = () =>
    setBook((current) => {
      const next = Math.max(0, ...current.pages.map((page) => page.pageNumber)) + 1;
      return { ...current, pages: [...current.pages, { pageNumber: next, text: "" }] };
    });

  const removePage = (pageNumber: number) =>
    setBook((current) => ({
      ...current,
      pages: current.pages.filter((page) => page.pageNumber !== pageNumber),
      explanations: (current.explanations ?? []).filter((item) => item.pageNumber !== pageNumber),
      glossary: (current.glossary ?? []).filter((item) => item.page !== pageNumber),
      quiz: (current.quiz ?? []).filter((item) => item.page !== pageNumber),
    }));

  const explanationOf = (pageNumber: number) =>
    (book.explanations ?? []).find((item) => item.pageNumber === pageNumber);

  const setExplanation = (pageNumber: number, patch: { title?: string; content?: string }) =>
    setBook((current) => {
      const explanations = [...(current.explanations ?? [])];
      const index = explanations.findIndex((item) => item.pageNumber === pageNumber);
      if (index >= 0) explanations[index] = { ...explanations[index], ...patch };
      else explanations.push({ pageNumber, title: patch.title ?? "", content: patch.content ?? "" });
      return { ...current, explanations };
    });

  const save = async () => {
    setErrors([]);
    let translations: BookFile["translations"];
    let glossary: BookFile["glossary"];
    let quiz: BookFile["quiz"];
    try {
      translations = translationsText.trim() ? JSON.parse(translationsText) : undefined;
    } catch {
      setErrors(["translations ليست JSON صالحًا."]);
      return;
    }
    try {
      glossary = glossaryText.trim() ? JSON.parse(glossaryText) : undefined;
    } catch {
      setErrors(["glossary ليست JSON صالحًا."]);
      return;
    }
    try {
      quiz = quizText.trim() ? JSON.parse(quizText) : undefined;
    } catch {
      setErrors(["quiz ليست JSON صالحًا."]);
      return;
    }
    const assembled: BookFile = {
      ...book,
      meta: {
        ...book.meta,
        outcomes: lines(outcomes),
        tags: tags.split(/[,\n]/).map((value) => value.trim()).filter(Boolean),
        suggestedQuestions: lines(questions),
      },
      keyPoints: lines(keyPoints),
      translations,
      glossary,
      quiz,
      explanations: (book.explanations ?? []).filter((item) => item.title.trim() || item.content.trim()),
    };
    const problems = validateBookFile(assembled, `${assembled.meta.id}.json`);
    if (problems.length) {
      setErrors(problems);
      return;
    }
    setBusy(true);
    try {
      const result = await libraryApi<{ ok: true; commit: CommitInfo }>({ action: "save", book: assembled });
      onSaved("حُفظ الكتاب وأُنشئ commit على GitHub. سيظهر التحديث بعد إعادة نشر Netlify (دقيقة تقريبًا).", result.commit);
    } catch (error) {
      const apiError = error as ApiError;
      setErrors([apiError.message, ...(apiError.errors ?? [])]);
    } finally {
      setBusy(false);
    }
  };

  const sortedPages = useMemo(() => [...book.pages].sort((a, b) => a.pageNumber - b.pageNumber), [book.pages]);

  return (
    <div className="rounded-xl border border-brand/30 bg-sheet p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-white">
            {originalId ? `تحرير «${book.meta.title}»` : `كتاب جديد — ${book.meta.id}`}
          </h2>
          <p className="mt-1 text-[13px] text-slate-500">
            الحفظ يرفع commit إلى GitHub ويُعيد Netlify البناء تلقائيًا. لن يُنشر أي تعديل للطلاب قبل انتهاء النشر.
          </p>
        </div>
        <button type="button" onClick={onCancel} className={buttonStyles("ghost", "sm")}>
          <X className="h-4 w-4" />
          إلغاء
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {(
          [
            ["basics", "الأساسيات"],
            ["pages", `الصفحات (${book.pages.length})`],
            ["advanced", "الترجمة والمصطلحات والاختبار"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={buttonStyles(tab === id ? "primary" : "secondary", "sm")}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "basics" ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label>
            <span className={fieldLabel}>المعرّف (id)</span>
            <input
              dir="ltr"
              className={smallInput}
              value={book.meta.id}
              disabled={Boolean(originalId)}
              onChange={(event) => setMeta({ id: event.target.value })}
            />
          </label>
          <label>
            <span className={fieldLabel}>العنوان</span>
            <input className={smallInput} value={book.meta.title} onChange={(event) => setMeta({ title: event.target.value })} />
          </label>
          <label>
            <span className={fieldLabel}>العنوان الإنجليزي (اختياري)</span>
            <input className={smallInput} dir="ltr" value={book.meta.titleEn ?? ""} onChange={(event) => setMeta({ titleEn: event.target.value })} />
          </label>
          <label>
            <span className={fieldLabel}>المادة</span>
            <input className={smallInput} value={book.meta.subject} onChange={(event) => setMeta({ subject: event.target.value })} />
          </label>
          <label>
            <span className={fieldLabel}>التصنيف (categoryId)</span>
            <input className={smallInput} dir="ltr" list="fahimni-categories" value={book.meta.categoryId} onChange={(event) => setMeta({ categoryId: event.target.value })} />
            <datalist id="fahimni-categories">
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.title}</option>
              ))}
            </datalist>
          </label>
          <label>
            <span className={fieldLabel}>المستوى (اختياري)</span>
            <input className={smallInput} value={book.meta.level ?? ""} onChange={(event) => setMeta({ level: event.target.value })} />
          </label>
          <label>
            <span className={fieldLabel}>المدرّس (اختياري)</span>
            <input className={smallInput} value={book.meta.instructor ?? ""} onChange={(event) => setMeta({ instructor: event.target.value })} />
          </label>
          <label>
            <span className={fieldLabel}>الفصل (اختياري)</span>
            <input className={smallInput} value={book.meta.semester ?? ""} onChange={(event) => setMeta({ semester: event.target.value })} />
          </label>
          <label>
            <span className={fieldLabel}>لغة المصدر</span>
            <select className={smallInput} value={book.meta.sourceLang} onChange={(event) => setMeta({ sourceLang: event.target.value as BookMeta["sourceLang"] })}>
              <option value="ar">العربية</option>
              <option value="en">الإنجليزية</option>
              <option value="mixed">مختلط</option>
              <option value="other">أخرى</option>
            </select>
          </label>
          <label>
            <span className={fieldLabel}>الأيقونة</span>
            <select className={smallInput} value={book.meta.icon} onChange={(event) => setMeta({ icon: event.target.value as BookIcon })}>
              {BOOK_ICONS.map((icon) => (
                <option key={icon} value={icon}>{icon}</option>
              ))}
            </select>
          </label>
          <label>
            <span className={fieldLabel}>اللون (hex)</span>
            <input className={smallInput} dir="ltr" value={book.meta.color} onChange={(event) => setMeta({ color: event.target.value })} />
          </label>
          <label className="sm:col-span-2">
            <span className={fieldLabel}>الوصف</span>
            <textarea className={smallInput} rows={3} value={book.meta.description} onChange={(event) => setMeta({ description: event.target.value })} />
          </label>
          <label>
            <span className={fieldLabel}>ماذا ستتعلم؟ (سطر لكل نقطة)</span>
            <textarea className={smallInput} rows={4} value={outcomes} onChange={(event) => setOutcomes(event.target.value)} />
          </label>
          <label>
            <span className={fieldLabel}>وسوم مفصولة بفاصلة</span>
            <textarea className={smallInput} rows={2} value={tags} onChange={(event) => setTags(event.target.value)} />
          </label>
          <label>
            <span className={fieldLabel}>أسئلة مقترحة للشات (سطر لكل سؤال)</span>
            <textarea className={smallInput} rows={4} value={questions} onChange={(event) => setQuestions(event.target.value)} />
          </label>
          <label>
            <span className={fieldLabel}>النقاط الأساسية (سطر لكل نقطة)</span>
            <textarea className={smallInput} rows={4} value={keyPoints} onChange={(event) => setKeyPoints(event.target.value)} />
          </label>
          <label className="sm:col-span-2">
            <span className={fieldLabel}>نبذة الكتاب (overview)</span>
            <textarea className={smallInput} rows={3} value={book.overview} onChange={(event) => setBook((current) => ({ ...current, overview: event.target.value }))} />
          </label>
          <label className="sm:col-span-2">
            <span className={fieldLabel}>ملخص الكتاب (Markdown)</span>
            <textarea className={smallInput} rows={5} value={book.summary} onChange={(event) => setBook((current) => ({ ...current, summary: event.target.value }))} />
          </label>
        </div>
      ) : null}

      {tab === "pages" ? (
        <div className="mt-4 grid gap-4">
          {sortedPages.map((page) => (
            <div key={page.pageNumber} className="rounded-lg border border-white/10 bg-paper/40 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13.5px] font-semibold text-slate-200">صفحة {page.pageNumber}</p>
                <button
                  type="button"
                  onClick={() => removePage(page.pageNumber)}
                  className="focus-ring inline-flex items-center gap-1 text-[12.5px] text-pen-dark hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  حذف الصفحة (ومعها شرحها/أسئلتها)
                </button>
              </div>
              <label className="mt-2 block">
                <span className={fieldLabel}>النص الأصلي</span>
                <textarea
                  className={smallInput}
                  rows={6}
                  value={page.text}
                  onChange={(event) => updatePageText(page.pageNumber, event.target.value)}
                />
              </label>
              <div className="mt-3 grid gap-2 sm:grid-cols-[1fr]">
                <label>
                  <span className={fieldLabel}>عنوان الشرح</span>
                  <input
                    className={smallInput}
                    value={explanationOf(page.pageNumber)?.title ?? ""}
                    onChange={(event) => setExplanation(page.pageNumber, { title: event.target.value })}
                  />
                </label>
                <label>
                  <span className={fieldLabel}>نص الشرح (Markdown — ### الخلاصة / ### الشرح / ### المصطلحات)</span>
                  <textarea
                    className={smallInput}
                    rows={7}
                    value={explanationOf(page.pageNumber)?.content ?? ""}
                    onChange={(event) => setExplanation(page.pageNumber, { content: event.target.value })}
                  />
                </label>
              </div>
            </div>
          ))}
          <button type="button" onClick={addPage} className={buttonStyles("secondary", "sm", "w-fit")}>
            <Plus className="h-3.5 w-3.5" />
            أضف صفحة
          </button>
        </div>
      ) : null}

      {tab === "advanced" ? (
        <div className="mt-4 grid gap-4">
          <p className="text-[13px] leading-7 text-slate-500">
            هذه الأقسام بصيغة JSON. اتركها فارغة إن لم تحتجها. أمثلة: الترجمة{" "}
            <code dir="ltr" className="rounded bg-white/10 px-1">{"{\"ar\":[{\"pageNumber\":1,\"content\":\"...\"}]}"}</code>{" "}
            · المصطلحات <code dir="ltr" className="rounded bg-white/10 px-1">{"[{\"term\":\"...\",\"meaning\":\"...\",\"page\":1}]"}</code>.
          </p>
          <label>
            <span className={fieldLabel}>الترجمات (translations)</span>
            <textarea dir="ltr" className={`${smallInput} font-mono text-[12.5px]`} rows={9} value={translationsText} onChange={(event) => setTranslationsText(event.target.value)} placeholder='{"ar":[{"pageNumber":1,"content":"..."}]}' />
          </label>
          <label>
            <span className={fieldLabel}>المصطلحات (glossary)</span>
            <textarea dir="ltr" className={`${smallInput} font-mono text-[12.5px]`} rows={8} value={glossaryText} onChange={(event) => setGlossaryText(event.target.value)} placeholder='[{"term":"Clutch","arabic":"القابض","meaning":"...","page":1}]' />
          </label>
          <label>
            <span className={fieldLabel}>الاختبار (quiz)</span>
            <textarea dir="ltr" className={`${smallInput} font-mono text-[12.5px]`} rows={10} value={quizText} onChange={(event) => setQuizText(event.target.value)} placeholder='[{"type":"mcq","question":"...","options":["أ","ب"],"answerIndex":0,"explanation":"...","page":1}]' />
          </label>
        </div>
      ) : null}

      {errors.length ? (
        <ul role="alert" className="mt-4 space-y-1 rounded-lg border border-rose-400/30 bg-rose-500/[0.07] p-3 text-[13px] leading-6 text-pen-dark">
          {errors.slice(0, 20).map((error) => (
            <li key={error}>• {error}</li>
          ))}
        </ul>
      ) : null}

      <div className="mt-5 flex flex-wrap gap-2 border-t border-white/10 pt-4">
        <button type="button" onClick={() => void save()} disabled={busy} className={buttonStyles("primary", "md")}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          حفظ ونشر (commit)
        </button>
        <button type="button" onClick={onCancel} className={buttonStyles("secondary", "md")}>
          إلغاء
        </button>
      </div>
    </div>
  );
}

/** إدارة محتوى رفّ الكتب من لوحة الأدمن (عبر GitHub). */
export function ShelfAdmin() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [configured, setConfigured] = useState(true);
  const [missing, setMissing] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error"; url?: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ book: BookFile; originalId: string | null } | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [savingCategories, setSavingCategories] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch("/api/admin/library", { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as {
        configured?: boolean;
        missing?: string[];
        repo?: string;
        branch?: string;
        repoUrl?: string;
        books?: RemoteBookSummary[];
        categories?: Category[];
        error?: string;
      };
      if (response.status === 401) {
        window.location.reload();
        return;
      }
      if (!response.ok) throw new Error(data.error ?? "تعذّر تحميل محتوى الرف.");
      if (!data.configured) {
        setConfigured(false);
        setMissing(data.missing ?? []);
        setSnapshot(null);
        return;
      }
      setConfigured(true);
      const next: Snapshot = {
        repo: data.repo ?? "",
        branch: data.branch ?? "",
        repoUrl: data.repoUrl ?? "",
        books: data.books ?? [],
        categories: data.categories ?? [],
      };
      setSnapshot(next);
      setCategories(next.categories.map((category) => ({ ...category })));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "تعذّر التحميل.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openEdit = async (id: string) => {
    setBusyId(id);
    setMessage(null);
    try {
      const data = await libraryApi<{ ok: true; book: BookFile }>({ action: "get", id });
      setEditing({ book: data.book, originalId: id });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "تعذّر فتح الكتاب.", tone: "error" });
    } finally {
      setBusyId(null);
    }
  };

  const toggleHidden = async (book: RemoteBookSummary) => {
    setBusyId(book.id);
    setMessage(null);
    try {
      await libraryApi({ action: "set_hidden", id: book.id, hidden: !book.hidden });
      setMessage({
        text: book.hidden ? `نُشر «${book.title}» — سيظهر بعد إعادة النشر.` : `أُخفي «${book.title}» من الرف والبحث — سيختفي بعد إعادة النشر.`,
        tone: "ok",
      });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "فشلت العملية.", tone: "error" });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (book: RemoteBookSummary) => {
    if (!window.confirm(`حذف «${book.title}» (${book.id}.json) من المستودع نهائيًا؟ لا يمكن التراجع إلا من GitHub.`)) return;
    setBusyId(book.id);
    setMessage(null);
    try {
      await libraryApi({ action: "delete", id: book.id });
      setMessage({ text: `حُذف «${book.title}» من المستودع. سيختفي من الموقع بعد إعادة نشر Netlify.`, tone: "ok" });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "فشل الحذف.", tone: "error" });
    } finally {
      setBusyId(null);
    }
  };

  const onImported = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as BookFile;
      if (!parsed || typeof parsed !== "object" || !parsed.meta) throw new Error("الملف لا يشبه ملف كتاب.");
      setEditing({ book: parsed, originalId: null });
      setMessage(null);
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "ملف JSON غير صالح.", tone: "error" });
    }
  };

  const moveCategory = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= categories.length) return;
    setCategories((current) => {
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const saveCategories = async () => {
    setSavingCategories(true);
    setMessage(null);
    const errors = validateCategories({ categories });
    if (errors.length) {
      setMessage({ text: errors.join(" "), tone: "error" });
      setSavingCategories(false);
      return;
    }
    try {
      const result = await libraryApi<{ ok: true; commit: CommitInfo }>({
        action: "save_categories",
        categories: categories.map((category, index) => ({ ...category, order: index })),
      });
      setMessage({
        text: "حُفظت التصنيفات على GitHub. سيظهر الترتيب الجديد بعد إعادة نشر Netlify.",
        tone: "ok",
        url: result.commit.commitUrl,
      });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "فشل حفظ التصنيفات.", tone: "error" });
    } finally {
      setSavingCategories(false);
    }
  };

  if (loading && !snapshot) {
    return (
      <div className="flex items-center gap-2 text-[14px] text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" />
        نقرأ محتوى الرف من GitHub…
      </div>
    );
  }

  if (!configured) {
    return (
      <section className="rounded-xl border border-white/10 bg-sheet p-5">
        <h2 className="text-[17px] font-semibold text-white">إدارة محتوى الرف</h2>
        <p className="mt-2 text-[14px] leading-8 text-slate-400">
          هذه اللوحة تحرّر كتب <code dir="ltr">content/library/books</code> في مستودع GitHub. تحتاج أولًا إضافة
          متغيرين في Netlify → Site configuration → Environment variables ثم إعادة نشر:
        </p>
        <ul className="mt-3 space-y-1.5 text-[13.5px] text-slate-300" dir="ltr">
          {missing.map((name) => (
            <li key={name}>• <code className="rounded bg-white/10 px-1.5 py-0.5">{name}</code></li>
          ))}
        </ul>
        <p className="mt-3 text-[13.5px] leading-7 text-slate-500">
          ‏<code dir="ltr">GITHUB_TOKEN</code>: توكن Fine-grained من GitHub بصلاحية <b>Contents: Read and write</b> على مستودع الموقع فقط.{" "}
          ‏<code dir="ltr">GITHUB_REPOSITORY</code>: بصيغة <code dir="ltr">owner/repo</code> (واختياريًا <code dir="ltr">GITHUB_BRANCH</code> إن لم يكن الفرع الافتراضي).
        </p>
        <button type="button" onClick={() => void load()} className={buttonStyles("secondary", "sm", "mt-4")}>
          <RefreshCw className="h-3.5 w-3.5" />
          أعد المحاولة بعد إضافة المتغيرات
        </button>
      </section>
    );
  }

  if (editing) {
    return (
      <BookEditor
        key={`${editing.originalId ?? "new"}-${editing.book.meta.id}`}
        initial={editing.book}
        originalId={editing.originalId}
        categories={categories}
        onCancel={() => setEditing(null)}
        onSaved={(text, commit) => {
          setEditing(null);
          setMessage({ text, tone: "ok", url: commit.commitUrl });
          void load();
        }}
      />
    );
  }

  return (
    <div className="grid gap-4">
      <section className="rounded-xl border border-white/10 bg-sheet p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[17px] font-semibold text-white">إدارة محتوى الرف</h2>
            <p className="mt-1 text-[13.5px] leading-7 text-slate-500">
              {snapshot?.repo} · فرع {snapshot?.branch || "الافتراضي"} — التعديلات تُحفظ كـ commit على GitHub ثم
              يعيد Netlify البناء.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void load()} disabled={loading} className={buttonStyles("secondary", "sm")}>
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              تحديث
            </button>
            <button
              type="button"
              onClick={() => {
                setMessage(null);
                setEditing({ book: emptyBook(categories), originalId: null });
              }}
              className={buttonStyles("primary", "sm")}
            >
              <Plus className="h-3.5 w-3.5" />
              كتاب جديد
            </button>
            <button type="button" onClick={() => importRef.current?.click()} className={buttonStyles("secondary", "sm")}>
              استيراد JSON
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void onImported(file);
              }}
            />
          </div>
        </div>
        {snapshot?.repoUrl ? (
          <a href={snapshot.repoUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-[13px] text-brand-soft underline underline-offset-4">
            <ExternalLink className="h-3.5 w-3.5" />
            فتح المستودع
          </a>
        ) : null}
      </section>

      {loadError ? (
        <p role="alert" className="rounded-lg border border-rose-400/30 bg-rose-500/[0.07] p-3 text-[13.5px] text-pen-dark">
          {loadError}
        </p>
      ) : null}
      {message ? (
        <p role="status" className={`rounded-lg border p-3 text-[13.5px] leading-7 ${message.tone === "ok" ? "border-brand/30 bg-brand/[0.05] text-slate-300" : "border-rose-400/30 bg-rose-500/[0.07] text-pen-dark"}`}>
          {message.text}
          {message.url ? (
            <>
              {" "}
              <a href={message.url} target="_blank" rel="noopener noreferrer" className="underline">
                عرض الـ commit
              </a>
            </>
          ) : null}
        </p>
      ) : null}

      <section className="grid gap-2.5">
        {snapshot?.books.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-sheet p-5 text-[14px] text-slate-400">
            ما في كتب في المجلد بعد. اضغط «كتاب جديد» أو استورد ملف JSON.
          </p>
        ) : null}
        {snapshot?.books.map((book) => (
          <article key={book.id} className="rounded-xl border border-white/10 bg-sheet p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="flex flex-wrap items-center gap-2 text-[15px] font-medium text-white">
                  {book.title}
                  {book.hidden ? (
                    <span className="rounded-full border border-white/20 px-2 py-0.5 text-[11.5px] text-slate-400">مخفي</span>
                  ) : null}
                  {book.error ? (
                    <span className="rounded-full border border-rose-400/30 px-2 py-0.5 text-[11.5px] text-pen-dark">ملف به خطأ</span>
                  ) : null}
                </h3>
                <p className="mt-1 text-[13px] text-slate-500">
                  <span dir="ltr">{book.id}</span> · {book.subject || "بلا مادة"} · {book.pages} صفحة · {book.quizCount} سؤال
                  {book.translations.length ? ` · ترجمة: ${book.translations.join("، ")}` : ""}
                </p>
                {book.error ? <p className="mt-1 text-[12.5px] text-pen-dark">{book.error}</p> : null}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => void openEdit(book.id)} disabled={busyId === book.id} className={buttonStyles("secondary", "sm")}>
                  <Pencil className="h-3.5 w-3.5" />
                  تحرير
                </button>
                <button type="button" onClick={() => void toggleHidden(book)} disabled={busyId === book.id} className={buttonStyles("secondary", "sm")}>
                  {book.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  {book.hidden ? "نشر" : "إخفاء"}
                </button>
                <button type="button" onClick={() => void remove(book)} disabled={busyId === book.id} className={buttonStyles("danger", "sm")}>
                  <Trash2 className="h-3.5 w-3.5" />
                  حذف
                </button>
              </div>
            </div>
            <p className="mt-2 text-[12.5px] text-slate-500" dir="ltr">{book.file}</p>
          </article>
        ))}
      </section>

      <section className="rounded-xl border border-white/10 bg-sheet p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-[16px] font-semibold text-white">
          <BookOpen className="h-4 w-4 text-brand" />
          تصنيفات الرف
        </h2>
        <p className="mt-1 text-[13px] leading-7 text-slate-500">
          الترتيب هنا هو ترتيب ظهور الرفوف. عدّل ثم احفظ (commit على GitHub).
        </p>
        <div className="mt-3 grid gap-2">
          {categories.map((category, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_1.5fr_auto]">
              <input
                className={smallInput}
                dir="ltr"
                placeholder="id"
                value={category.id}
                onChange={(event) => setCategories((current) => current.map((item, i) => (i === index ? { ...item, id: event.target.value } : item)))}
              />
              <input
                className={smallInput}
                placeholder="العنوان"
                value={category.title}
                onChange={(event) => setCategories((current) => current.map((item, i) => (i === index ? { ...item, title: event.target.value } : item)))}
              />
              <input
                className={smallInput}
                placeholder="وصف قصير (اختياري)"
                value={category.subtitle ?? ""}
                onChange={(event) => setCategories((current) => current.map((item, i) => (i === index ? { ...item, subtitle: event.target.value } : item)))}
              />
              <div className="flex gap-1">
                <button type="button" onClick={() => moveCategory(index, -1)} className={buttonStyles("secondary", "sm", "px-2")} aria-label="تحريك لأعلى">
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => moveCategory(index, 1)} className={buttonStyles("secondary", "sm", "px-2")} aria-label="تحريك لأسفل">
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCategories((current) => current.filter((_, i) => i !== index))}
                  className={buttonStyles("danger", "sm", "px-2")}
                  aria-label="حذف التصنيف"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCategories((current) => [...current, { id: `new-shelf-${current.length + 1}`, title: "رف جديد" }])}
            className={buttonStyles("secondary", "sm")}
          >
            <Plus className="h-3.5 w-3.5" />
            تصنيف جديد
          </button>
          <button type="button" onClick={() => void saveCategories()} disabled={savingCategories} className={buttonStyles("primary", "sm")}>
            {savingCategories ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            حفظ التصنيفات
          </button>
        </div>
      </section>
    </div>
  );
}
