import { accessHeaders } from "@/lib/userKey";
import type { BookFile, CatalogBook, SearchDoc, SearchIndexFile } from "./types";
import { loadBook } from "./catalog";

/* ------------------------------------------------------------------ */
/*  تطبيع النص العربي/الإنجليزي للبحث                                    */
/* ------------------------------------------------------------------ */

const STOP = new Set([
  "ما", "ماذا", "هل", "كيف", "لماذا", "متى", "اين", "من", "في", "على", "عن", "الى", "هذا", "هذه", "ذلك",
  "تلك", "التي", "الذي", "هو", "هي", "او", "ثم", "مع", "لي", "لنا", "اشرح", "شرح", "لي", "عن", "بين", "الفرق",
  "the", "a", "an", "of", "to", "in", "is", "are", "and", "or", "what", "how", "why", "between", "difference",
]);

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه");
}

export function tokenize(text: string): string[] {
  const words = normalize(text).match(/[؀-ۿa-z0-9]{2,}/g) ?? [];
  return words
    .map((word) => word.replace(/^(وال|بال|كال|فال|لل|ال)/, ""))
    .filter((word) => word.length > 1 && !STOP.has(word));
}

/* ------------------------------------------------------------------ */
/*  فهرس البحث داخل الصفحات                                             */
/* ------------------------------------------------------------------ */

interface PreparedDoc {
  doc: SearchDoc;
  title: string;
  body: string;
}

let indexPromise: Promise<PreparedDoc[]> | null = null;

export function loadSearchIndex(): Promise<PreparedDoc[]> {
  if (!indexPromise) {
    indexPromise = fetch("/api/search", { cache: "no-store", headers: accessHeaders() })
      .then((response) => {
        if (!response.ok) throw new Error("search-index");
        return response.json() as Promise<SearchIndexFile>;
      })
      .then((file) =>
        file.docs.map((doc) => ({
          doc,
          title: normalize(doc.t),
          body: normalize(`${doc.e} ${doc.o}`),
        })),
      )
      .catch(() => {
        indexPromise = null;
        return [] as PreparedDoc[];
      });
  }
  return indexPromise;
}

export interface PageHit {
  bookId: string;
  page: number;
  title: string;
  snippet: string;
  score: number;
}

function makeSnippet(doc: SearchDoc, tokens: string[]): string {
  const source = `${doc.e} ${doc.o}`.replace(/\s+/g, " ");
  const normalized = normalize(source);
  let at = -1;
  for (const token of tokens) {
    const index = normalized.indexOf(token);
    if (index >= 0 && (at < 0 || index < at)) at = index;
  }
  if (at < 0) return source.slice(0, 140);
  const start = Math.max(0, at - 50);
  const end = Math.min(source.length, at + 110);
  return `${start > 0 ? "…" : ""}${source.slice(start, end)}${end < source.length ? "…" : ""}`;
}

export function searchPages(index: PreparedDoc[], query: string, limit = 12): PageHit[] {
  const tokens = [...new Set(tokenize(query))];
  if (tokens.length === 0) return [];

  const hits: PageHit[] = [];
  for (const { doc, title, body } of index) {
    let score = 0;
    let matched = 0;
    for (const token of tokens) {
      let count = 0;
      let from = 0;
      while (count < 20) {
        const at = body.indexOf(token, from);
        if (at < 0) break;
        count += 1;
        from = at + token.length;
      }
      const inTitle = title.includes(token);
      if (count > 0 || inTitle) matched += 1;
      score += (count > 0 ? 1 + Math.log(1 + count) : 0) + (inTitle ? 3 : 0);
    }
    // كل كلمات الاستعلام يجب أن تظهر (أو كلها إلا واحدة في الاستعلامات الطويلة)
    const needed = tokens.length >= 4 ? tokens.length - 1 : tokens.length;
    if (matched < needed || score <= 0) continue;
    hits.push({ bookId: doc.b, page: doc.p, title: doc.t, snippet: makeSnippet(doc, tokens), score });
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** هل يطابق الكتاب الاستعلام من بياناته (الاسم، المادة، الوسوم، الوصف)؟ */
export function bookMatches(book: CatalogBook, query: string): boolean {
  const tokens = tokenize(query);
  if (tokens.length === 0) return true;
  const haystack = normalize(
    [book.title, book.titleEn, book.subject, book.description, book.tags.join(" "), book.instructor, book.semester]
      .filter(Boolean)
      .join(" "),
  );
  return tokens.every((token) => haystack.includes(token));
}

/* ------------------------------------------------------------------ */
/*  سياق الشات عبر المكتبة كلها                                          */
/* ------------------------------------------------------------------ */

export interface LibraryContext {
  documentText: string;
  explanation: string;
  sources: Array<{ title: string; page: number }>;
}

const LIBRARY_CHARS = 17_000;

/**
 * يختار أنسب الصفحات من كل الكتب لسؤال الطالب، ويجمعها بنص أصلها وشرحها
 * مع اسم الكتاب ليذكره المساعد في إجابته.
 */
export async function buildLibraryContext(
  question: string,
  books: CatalogBook[],
): Promise<LibraryContext> {
  const index = await loadSearchIndex();
  const hits = searchPages(index, question, 10);
  const byId = new Map(books.map((book) => [book.id, book]));

  const wanted = new Map<string, number[]>();
  for (const hit of hits) {
    if (!byId.has(hit.bookId)) continue;
    wanted.set(hit.bookId, [...(wanted.get(hit.bookId) ?? []), hit.page]);
  }

  // لا نتائج مطابقة: نرسل أوصاف الكتب ليعرف المساعد ما في المكتبة ويوجّه الطالب.
  const catalogLines = books
    .map((book) => `- ${book.title} (${book.subject}): ${book.description}`)
    .join("\n");

  const loaded: Array<{ meta: CatalogBook; file: BookFile; pages: number[] }> = [];
  for (const [bookId, pages] of [...wanted.entries()].slice(0, 3)) {
    const meta = byId.get(bookId);
    if (!meta) continue;
    try {
      loaded.push({ meta, file: await loadBook(meta.file), pages });
    } catch {
      // كتاب لم يُحمَّل: نكمل بالباقي
    }
  }

  const sources: Array<{ title: string; page: number }> = [];
  const blocks: string[] = [];
  const explained: string[] = [];
  let used = 0;
  for (const { meta, file, pages } of loaded) {
    const originals = new Map(file.pages.map((page) => [page.pageNumber, page.text]));
    const explanations = new Map(file.explanations.map((item) => [item.pageNumber, item]));
    for (const page of [...new Set(pages)].sort((a, b) => a - b)) {
      const text = (originals.get(page) ?? "").trim().slice(0, 2600);
      const explained1 = explanations.get(page);
      const block = `--- كتاب «${meta.title}» (${meta.subject}) — صفحة ${page} ---\n${text}`;
      if (used + block.length > LIBRARY_CHARS) continue;
      used += block.length;
      blocks.push(block);
      if (explained1) explained.push(`### «${meta.title}» ص ${page} — ${explained1.title}\n${explained1.content.slice(0, 1400)}`);
      sources.push({ title: meta.title, page });
    }
  }

  return {
    documentText: blocks.length ? blocks.join("\n\n") : `[لا توجد صفحات مطابقة لهذا السؤال في المكتبة]\n\nكتب المكتبة:\n${catalogLines}`,
    explanation: explained.length ? explained.join("\n\n") : `كتب المكتبة المتاحة:\n${catalogLines}`,
    sources,
  };
}
