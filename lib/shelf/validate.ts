import { BOOK_ICONS, type BookFile } from "./types";

const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * تحقق من صحة ملف كتاب قبل حفظه من لوحة الأدمن (يشبه تحقق build-library-index).
 * يعيد قائمة أخطاء عربية فارغة إن كان الكتاب صالحًا.
 */
export function validateBookFile(file: unknown, fileName?: string): string[] {
  const errors: string[] = [];
  if (!isObject(file)) return ["الملف ليس كائن JSON صالحًا."];
  if (file.schema !== 1) errors.push("schema يجب أن تكون 1.");

  const meta = file.meta;
  if (!isObject(meta)) return [...errors, "meta مفقود."];

  for (const key of ["id", "title", "subject", "categoryId", "description"]) {
    if (!isNonEmptyString(meta[key])) errors.push(`meta.${key} مطلوب.`);
  }
  if (isNonEmptyString(meta.id) && !ID_PATTERN.test(meta.id)) {
    errors.push("meta.id: أحرف إنجليزية صغيرة وأرقام وشرطات فقط (مثل thermo-1).");
  }
  if (fileName && isNonEmptyString(meta.id) && `${meta.id}.json` !== fileName) {
    errors.push(`اسم الملف يجب أن يكون ${meta.id}.json`);
  }
  if (meta.color !== undefined && !/^#[0-9a-fA-F]{6}$/.test(String(meta.color))) {
    errors.push("meta.color يجب أن يكون لونًا hex مثل #1F3A8A.");
  }
  if (meta.icon !== undefined && !BOOK_ICONS.includes(meta.icon as never)) {
    errors.push("meta.icon غير معروف.");
  }
  if (meta.sourceLang !== undefined && !["ar", "en", "mixed", "other"].includes(String(meta.sourceLang))) {
    errors.push("meta.sourceLang يجب أن تكون ar/en/mixed/other.");
  }
  for (const key of ["outcomes", "tags", "suggestedQuestions"]) {
    if (meta[key] !== undefined && !(Array.isArray(meta[key]) && (meta[key] as unknown[]).every((v) => typeof v === "string"))) {
      errors.push(`meta.${key} يجب أن يكون مصفوفة نصوص.`);
    }
  }
  if (meta.hidden !== undefined && typeof meta.hidden !== "boolean") {
    errors.push("meta.hidden يجب أن تكون true/false.");
  }

  const pages = file.pages;
  const pageNumbers = new Set<number>();
  if (!Array.isArray(pages) || pages.length === 0) {
    errors.push("pages مطلوبة وغير فارغة.");
  } else {
    for (const page of pages) {
      if (!isObject(page)) {
        errors.push("كل صفحة يجب أن تكون كائنًا.");
        continue;
      }
      if (!Number.isInteger(page.pageNumber)) {
        errors.push("pageNumber يجب أن يكون عددًا صحيحًا.");
        continue;
      }
      if (pageNumbers.has(page.pageNumber as number)) errors.push(`الصفحة ${page.pageNumber} مكررة.`);
      pageNumbers.add(page.pageNumber as number);
      if (typeof page.text !== "string") errors.push(`نص الصفحة ${page.pageNumber} يجب أن يكون نصًا.`);
    }
  }

  const checkPage = (value: unknown, label: string) => {
    if (!isObject(value) || !Number.isInteger(value.pageNumber)) {
      errors.push(`${label}: pageNumber مطلوب.`);
      return;
    }
    if (!pageNumbers.has(value.pageNumber as number)) errors.push(`${label}: صفحة غير موجودة (${value.pageNumber}).`);
  };

  if (file.explanations !== undefined) {
    if (!Array.isArray(file.explanations)) errors.push("explanations يجب أن تكون مصفوفة.");
    else
      for (const item of file.explanations) {
        checkPage(item, "شرح");
        if (isObject(item) && typeof item.content === "string" && item.content.trim().length > 0 && typeof item.title !== "string") {
          errors.push(`شرح الصفحة ${item.pageNumber}: title مفقود.`);
        }
      }
  }

  if (file.translations !== undefined) {
    if (!isObject(file.translations)) errors.push("translations يجب أن تكون كائنًا بلغات.");
    else
      for (const [lang, list] of Object.entries(file.translations)) {
        if (!Array.isArray(list)) {
          errors.push(`ترجمة ${lang} يجب أن تكون مصفوفة.`);
          continue;
        }
        for (const item of list) {
          checkPage(item, `ترجمة ${lang}`);
          if (isObject(item) && typeof item.content !== "string") errors.push(`ترجمة ${lang}: content مطلوب.`);
        }
      }
  }

  if (file.glossary !== undefined) {
    if (!Array.isArray(file.glossary)) errors.push("glossary يجب أن تكون مصفوفة.");
    else
      for (const item of file.glossary) {
        if (!isObject(item) || !isNonEmptyString(item.term) || !isNonEmptyString(item.meaning)) {
          errors.push("كل مصطلح يحتاج term و meaning.");
          continue;
        }
        if (Number.isInteger(item.page) && !pageNumbers.has(item.page as number)) {
          errors.push(`مصطلح «${item.term}»: صفحة غير موجودة (${item.page}).`);
        }
      }
  }

  if (file.quiz !== undefined) {
    if (!Array.isArray(file.quiz)) errors.push("quiz يجب أن تكون مصفوفة.");
    else
      for (const [index, q] of file.quiz.entries()) {
        if (!isObject(q)) {
          errors.push(`سؤال ${index + 1}: غير صالح.`);
          continue;
        }
        if (!isNonEmptyString(q.question)) errors.push(`سؤال ${index + 1} بلا نص.`);
        if (!["mcq", "tf", "short"].includes(String(q.type))) errors.push(`سؤال ${index + 1}: type غير معروف.`);
        if (!Number.isInteger(q.page) || !pageNumbers.has(q.page as number)) {
          errors.push(`سؤال ${index + 1}: صفحة غير موجودة (${q.page}).`);
        }
        if (q.type === "mcq") {
          const options = q.options;
          if (!Array.isArray(options) || options.length < 2) errors.push(`سؤال ${index + 1}: خيارات غير كافية.`);
          if (!Number.isInteger(q.answerIndex) || !Array.isArray(options) || (q.answerIndex as number) < 0 || (q.answerIndex as number) >= options.length) {
            errors.push(`سؤال ${index + 1}: answerIndex غير صالح.`);
          }
        }
        if (q.type === "tf" && q.answerIndex !== 0 && q.answerIndex !== 1) {
          errors.push(`سؤال ${index + 1}: answerIndex لـ tf يجب أن يكون 0 أو 1.`);
        }
        if (q.type === "short" && !isNonEmptyString(q.answer)) {
          errors.push(`سؤال ${index + 1}: الإجابة النموذجية مفقودة.`);
        }
      }
  }

  return errors;
}

export interface Category {
  id: string;
  title: string;
  subtitle?: string;
  order?: number;
}

/** تحقق من تصنيفات الرف (public/library/categories.json). */
export function validateCategories(value: unknown): string[] {
  const errors: string[] = [];
  const list = isObject(value) ? value.categories : undefined;
  if (!Array.isArray(list)) return ["categories يجب أن تكون مصفوفة."];
  const seen = new Set<string>();
  for (const [index, item] of list.entries()) {
    if (!isObject(item)) {
      errors.push(`التصنيف ${index + 1}: غير صالح.`);
      continue;
    }
    if (!isNonEmptyString(item.id) || !/^[a-z0-9][a-z0-9_-]*$/.test(item.id)) {
      errors.push(`التصنيف ${index + 1}: id غير صالح.`);
    } else if (seen.has(item.id)) errors.push(`التصنيف ${item.id} مكرر.`);
    else seen.add(item.id);
    if (!isNonEmptyString(item.title)) errors.push(`التصنيف ${index + 1}: title مطلوب.`);
  }
  return errors;
}

export function normalizeBookForSave(input: BookFile): BookFile {
  const book: BookFile = { ...input };
  if (book.meta) {
    const meta = { ...book.meta } as BookMetaWithHidden;
    meta.id = String(meta.id).trim();
    meta.title = String(meta.title).trim();
    if (meta.hidden === false) delete meta.hidden;
    book.meta = meta as BookFile["meta"];
  }
  return book;
}

type BookMetaWithHidden = BookFile["meta"] & { hidden?: boolean };
