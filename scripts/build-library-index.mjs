#!/usr/bin/env node
/**
 * يبني فهرس المكتبة من ملفات الكتب:
 *   content/library/books/*.json  ->  public/library/index.json (عام)  +  content/library/search.json (خاص بالمشتركين)
 *
 * يعمل تلقائيًا قبل dev و build. كتاب غير صالح يُتجاهل مع تحذير حتى لا ينهار الموقع كله،
 * وبالخيار --strict يفشل الأمر (يُستخدم في library:check).
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const libDir = path.join(root, "public", "library");
const privDir = path.join(root, "content", "library");
const booksDir = path.join(privDir, "books");
const strict = process.argv.includes("--strict");

const ICONS = new Set([
  "gear", "clutch", "brake", "engine", "wheel", "bolt", "flask", "calc", "book", "code",
  "leaf", "heart", "atom", "chart", "globe", "pencil", "cpu", "wrench", "drop", "scale",
]);
const PALETTE = ["#1F3A8A", "#7A1F3D", "#0F5C4D", "#8A4B0F", "#3B2A7A", "#1F5F7A", "#6B2B1A", "#2D4A1F", "#5A1F6B", "#14532D"];
const SEARCH_EXPLANATION_CHARS = 700;
const SEARCH_ORIGINAL_CHARS = 500;

const problems = [];
const warn = (message) => problems.push(message);

function hash(text) {
  let value = 5381;
  for (let i = 0; i < text.length; i += 1) value = ((value << 5) + value + text.charCodeAt(i)) >>> 0;
  return value;
}

function stripMarkdown(text) {
  return String(text ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " ")
    .replace(/\$[^$\n]+\$/g, " ")
    .replace(/^\s*#{1,6}\s*/gm, "")
    .replace(/[*_`>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function words(text) {
  return (String(text ?? "").match(/[\p{L}\p{N}]+/gu) ?? []).length;
}

/** نفس منطق استخراج المصطلحات في الواجهة تقريبًا: يعدّ أسطر قسم «المصطلحات». */
function countTerms(explanations) {
  let count = 0;
  for (const item of explanations) {
    const match = String(item.content ?? "").match(/###\s*(?:🔑\s*)?المصطلحات[^\n]*\n([\s\S]*?)(?=\n###|\n##|$)/);
    if (match) count += (match[1].match(/^\s*[-*•]\s+.+$/gm) ?? []).length;
  }
  return count;
}

function validate(file, name) {
  const errors = [];
  if (!file || typeof file !== "object") return ["الملف ليس JSON صالحًا"];
  if (file.schema !== 1) errors.push("schema يجب أن تكون 1");
  const meta = file.meta;
  if (!meta || typeof meta !== "object") return [...errors, "meta مفقود"];
  for (const key of ["id", "title", "subject", "categoryId", "description"]) {
    if (typeof meta[key] !== "string" || !meta[key].trim()) errors.push(`meta.${key} مطلوب`);
  }
  if (meta.id && !/^[a-z0-9][a-z0-9-]*$/.test(meta.id)) errors.push("meta.id: أحرف إنجليزية صغيرة وأرقام وشرطات فقط");
  if (meta.id && `${meta.id}.json` !== name) errors.push(`اسم الملف يجب أن يكون ${meta.id}.json`);
  if (!Array.isArray(file.pages) || file.pages.length === 0) errors.push("pages فارغة");
  else {
    const seen = new Set();
    for (const page of file.pages) {
      if (!Number.isInteger(page.pageNumber)) errors.push("pageNumber يجب أن يكون عددًا صحيحًا");
      else if (seen.has(page.pageNumber)) errors.push(`الصفحة ${page.pageNumber} مكررة`);
      else seen.add(page.pageNumber);
    }
    for (const item of file.explanations ?? []) {
      if (!seen.has(item.pageNumber)) errors.push(`شرح لصفحة غير موجودة: ${item.pageNumber}`);
    }
    for (const [lang, list] of Object.entries(file.translations ?? {})) {
      for (const item of list) if (!seen.has(item.pageNumber)) errors.push(`ترجمة ${lang} لصفحة غير موجودة: ${item.pageNumber}`);
    }
    for (const [index, q] of (file.quiz ?? []).entries()) {
      if (!q.question) errors.push(`سؤال ${index + 1} بلا نص`);
      if (q.type === "mcq" && (!Array.isArray(q.options) || q.options.length < 2 || !Number.isInteger(q.answerIndex) || q.answerIndex >= q.options.length))
        errors.push(`سؤال ${index + 1}: خيارات أو answerIndex غير صالحة`);
      if (q.type === "tf" && q.answerIndex !== 0 && q.answerIndex !== 1) errors.push(`سؤال ${index + 1}: answerIndex لـ tf يجب أن يكون 0 أو 1`);
      if (q.type === "short" && !q.answer) errors.push(`سؤال ${index + 1}: الإجابة النموذجية مفقودة`);
      if (!["mcq", "tf", "short"].includes(q.type)) errors.push(`سؤال ${index + 1}: type غير معروف`);
      if (!seen.has(q.page)) errors.push(`سؤال ${index + 1}: صفحة غير موجودة (${q.page})`);
    }
  }
  return errors;
}

async function readCategories() {
  try {
    const raw = JSON.parse(await fs.readFile(path.join(libDir, "categories.json"), "utf8"));
    return Array.isArray(raw.categories) ? raw.categories : [];
  } catch {
    return [];
  }
}

async function main() {
  await fs.mkdir(booksDir, { recursive: true });
  const names = (await fs.readdir(booksDir)).filter((name) => name.endsWith(".json")).sort();
  const books = [];
  const docs = [];
  const ids = new Set();

  for (const name of names) {
    let file;
    try {
      file = JSON.parse(await fs.readFile(path.join(booksDir, name), "utf8"));
    } catch (error) {
      warn(`${name}: JSON غير صالح (${error.message})`);
      continue;
    }
    const errors = validate(file, name);
    if (errors.length) {
      errors.forEach((message) => warn(`${name}: ${message}`));
      continue;
    }
    const meta = file.meta;
    if (meta.hidden === true) continue; // مخفي من لوحة الأدمن — لا يظهر على الرف ولا في البحث
    if (ids.has(meta.id)) {
      warn(`${name}: المعرّف ${meta.id} مكرر`);
      continue;
    }
    ids.add(meta.id);

    const explanations = file.explanations ?? [];
    const quiz = file.quiz ?? [];
    const termsInText = countTerms(explanations);
    const glossaryExplicit = (file.glossary ?? []).length;
    const totalWords = explanations.reduce((sum, item) => sum + words(item.content), 0) || file.pages.reduce((sum, page) => sum + words(page.text), 0);

    books.push({
      id: meta.id,
      title: meta.title,
      titleEn: meta.titleEn || undefined,
      subject: meta.subject,
      categoryId: meta.categoryId,
      description: meta.description,
      outcomes: Array.isArray(meta.outcomes) ? meta.outcomes : [],
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      level: meta.level || undefined,
      instructor: meta.instructor || undefined,
      semester: meta.semester || undefined,
      color: /^#[0-9a-fA-F]{6}$/.test(meta.color ?? "") ? meta.color : PALETTE[hash(meta.id) % PALETTE.length],
      icon: ICONS.has(meta.icon) ? meta.icon : "book",
      addedAt: meta.addedAt || new Date().toISOString(),
      sample: meta.sample === true ? true : undefined,
      sourceLang: ["ar", "en", "mixed", "other"].includes(meta.sourceLang) ? meta.sourceLang : "mixed",
      suggestedQuestions: Array.isArray(meta.suggestedQuestions) ? meta.suggestedQuestions : [],
      stats: {
        pageCount: file.pages.length,
        explainedCount: explanations.length,
        glossaryCount: glossaryExplicit + termsInText,
        quizCount: quiz.length,
        translationLangs: Object.keys(file.translations ?? {}).filter((lang) => (file.translations[lang] ?? []).length > 0),
        readingMinutes: Math.max(1, Math.round(totalWords / 180)),
      },
      file: `books/${name}`,
    });

    const byPage = new Map(explanations.map((item) => [item.pageNumber, item]));
    for (const page of file.pages) {
      const item = byPage.get(page.pageNumber);
      docs.push({
        b: meta.id,
        p: page.pageNumber,
        t: item?.title ?? `صفحة ${page.pageNumber}`,
        e: stripMarkdown(item?.content).slice(0, SEARCH_EXPLANATION_CHARS),
        o: String(page.text ?? "").replace(/\s+/g, " ").trim().slice(0, SEARCH_ORIGINAL_CHARS),
      });
    }
  }

  const declared = await readCategories();
  const known = new Set(declared.map((category) => category.id));
  const categories = declared.map((category, index) => ({ order: index, ...category }));
  for (const book of books) {
    if (!known.has(book.categoryId)) {
      known.add(book.categoryId);
      categories.push({ id: book.categoryId, title: book.categoryId, order: categories.length });
      warn(`الرف «${book.categoryId}» غير معرّف في categories.json، أُضيف باسمه المعرّف.`);
    }
  }

  await fs.writeFile(
    path.join(libDir, "index.json"),
    `${JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), categories, books }, null, 2)}\n`,
  );
  await fs.mkdir(privDir, { recursive: true });
  await fs.writeFile(path.join(privDir, "search.json"), JSON.stringify({ version: 1, docs }));

  console.log(`[library] ${books.length} كتاب · ${docs.length} صفحة في فهرس البحث`);
  for (const message of problems) console.warn(`[library] تحذير: ${message}`);
  if (strict && problems.length) process.exit(1);
}

main().catch((error) => {
  console.error("[library] فشل بناء الفهرس:", error);
  process.exit(strict ? 1 : 0);
});
