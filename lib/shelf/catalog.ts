import { buildExplanationMarkdown, createInitialPageExplanations, isEmptyPage } from "@/lib/pages";
import { buildFlashcards, type Flashcard } from "@/lib/cards";
import { TF_OPTIONS } from "@/lib/exam";
import type { ExamQuestion, PageExplanation, StudySession } from "@/lib/types";
import { accessHeaders } from "@/lib/userKey";
import type { BookFile, BookQuizQuestion, ShelfCatalog } from "./types";

const BASE = "/library";

let catalogPromise: Promise<ShelfCatalog> | null = null;
const bookCache = new Map<string, Promise<BookFile>>();

async function fetchJson<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE}/${path}`, { cache: "no-cache" });
  if (!response.ok) throw new Error(`library:${response.status}`);
  return (await response.json()) as T;
}

/** فهرس الرف (كل الكتب بدون محتواها). */
export function loadCatalog(): Promise<ShelfCatalog> {
  if (!catalogPromise) {
    catalogPromise = fetchJson<ShelfCatalog>("index.json").catch((error) => {
      catalogPromise = null;
      throw error;
    });
  }
  return catalogPromise;
}

/** الكتاب كاملًا (يُحمَّل عند اختياره فقط ثم يُحفظ في الذاكرة). */
export function loadBook(file: string): Promise<BookFile> {
  let promise = bookCache.get(file);
  if (!promise) {
    const id = file.replace(/^books\//, "").replace(/\.json$/i, "");
    promise = fetch(`/api/book/${encodeURIComponent(id)}`, {
      cache: "no-store",
      headers: accessHeaders(),
    })
      .then((response) => {
        if (!response.ok) throw new Error(`book:${response.status}`);
        return response.json() as Promise<BookFile>;
      })
      .catch((error) => {
      bookCache.delete(file);
      throw error;
    });
    bookCache.set(file, promise);
  }
  return promise;
}

/** يحوّل الكتاب إلى جلسة مذاكرة تفهمها واجهة الشرح والامتحان والشات الموجودة. */
export function bookToSession(book: BookFile): StudySession {
  const numbers = book.pages.map((page) => page.pageNumber);
  const from = numbers.length ? Math.min(...numbers) : 1;
  const to = numbers.length ? Math.max(...numbers) : 1;
  const byPage = new Map(book.explanations.map((item) => [item.pageNumber, item]));

  const pageExplanations: PageExplanation[] = createInitialPageExplanations(book.pages, from, to).map((item) => {
    const authored = byPage.get(item.pageNumber);
    if (authored && authored.content.trim()) {
      return { pageNumber: item.pageNumber, status: "done", title: authored.title, content: authored.content };
    }
    return item;
  });

  return {
    fileName: book.meta.title,
    fileSize: 0,
    pageCount: Math.max(to, book.pages.length),
    pages: book.pages,
    selectedFrom: from,
    selectedTo: to,
    mode: "simple",
    language: book.meta.sourceLang,
    explanation: buildExplanationMarkdown(pageExplanations),
    generatedAt: book.meta.addedAt,
    truncated: false,
    pageExplanations,
  };
}

/** الترجمات الجاهزة بصيغة بطاقات الصفحات التي يعرضها تبويب «الترجمة». */
export function bookTranslations(book: BookFile, session: StudySession): Record<string, PageExplanation[]> {
  const result: Record<string, PageExplanation[]> = {};
  for (const [lang, pages] of Object.entries(book.translations ?? {})) {
    const byPage = new Map(pages.map((page) => [page.pageNumber, page.content]));
    result[lang] = createInitialPageExplanations(session.pages, session.selectedFrom, session.selectedTo).map(
      (item) => {
        const content = byPage.get(item.pageNumber);
        if (item.status === "empty") return item;
        return content?.trim() ? { ...item, status: "done" as const, content } : item;
      },
    );
  }
  return result;
}

/** أسئلة الاختبار الجاهزة بصيغة الامتحان الموجودة. */
export function bookQuiz(book: BookFile): ExamQuestion[] {
  return (book.quiz ?? []).map((item, index) => toExamQuestion(item, index));
}

function toExamQuestion(item: BookQuizQuestion, index: number): ExamQuestion {
  const id = `b${index + 1}`;
  if (item.type === "tf") {
    const value = item.answerIndex === 1 ? 1 : 0;
    return {
      id,
      type: "tf",
      question: item.question,
      options: [...TF_OPTIONS],
      answerIndex: value,
      answer: TF_OPTIONS[value],
      explanation: item.explanation ?? "",
      page: item.page,
    };
  }
  if (item.type === "mcq") {
    const options = item.options ?? [];
    const answerIndex = Math.min(Math.max(item.answerIndex ?? 0, 0), Math.max(options.length - 1, 0));
    return {
      id,
      type: "mcq",
      question: item.question,
      options,
      answerIndex,
      answer: options[answerIndex] ?? item.answer ?? "",
      explanation: item.explanation ?? "",
      page: item.page,
    };
  }
  return {
    id,
    type: "short",
    question: item.question,
    options: [],
    answerIndex: -1,
    answer: item.answer ?? "",
    explanation: item.explanation ?? "",
    page: item.page,
  };
}

/** مصطلحات الكتاب: ما كتبه المؤلف صراحةً + ما يُستخرج من قسم «المصطلحات» في الشرح. */
export function bookGlossary(book: BookFile, items: PageExplanation[]): Flashcard[] {
  const cards: Flashcard[] = [];
  const seen = new Set<string>();

  for (const entry of book.glossary ?? []) {
    const front = entry.term.trim();
    const key = front.toLowerCase();
    if (!front || seen.has(key)) continue;
    seen.add(key);
    cards.push({
      id: `g${cards.length}`,
      front,
      term: entry.arabic?.trim() || front,
      meaning: entry.meaning.trim(),
      page: entry.page,
    });
  }

  for (const card of buildFlashcards(items)) {
    const key = card.front.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cards.push({ ...card, id: `d${cards.length}` });
  }

  return cards.sort((a, b) => a.page - b.page || a.front.localeCompare(b.front));
}

export { isEmptyPage };
