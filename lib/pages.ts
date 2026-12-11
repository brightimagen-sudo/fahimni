import { normalizeMath } from "./latex";
import { meaningfulLength } from "./text";
import type { ExtractedPage, PageExplanation } from "./types";

/** Pages with less meaningful text than this are shown as "no extractable text". */
export const EMPTY_PAGE_THRESHOLD = 25;

export const EMPTY_PAGE_MESSAGE =
  "لا تحتوي هذه الصفحة على نص قابل للاستخراج — غالبًا هي صورة أو رسم أو صفحة فارغة. راجع الصفحة الأصلية في ملفك للاطلاع على ما فيها من أشكال.";

export function isEmptyPage(page: ExtractedPage): boolean {
  return meaningfulLength(page.text) < EMPTY_PAGE_THRESHOLD;
}

/** Creates the initial, one-card-per-page list: the card count always equals the page count. */
export function createInitialPageExplanations(
  pages: ExtractedPage[],
  from: number,
  to: number,
): PageExplanation[] {
  return pages
    .filter((page) => page.pageNumber >= from && page.pageNumber <= to)
    .sort((a, b) => a.pageNumber - b.pageNumber)
    .map((page) =>
      isEmptyPage(page)
        ? {
            pageNumber: page.pageNumber,
            status: "empty" as const,
            title: "صفحة بلا نص",
            content: EMPTY_PAGE_MESSAGE,
          }
        : {
            pageNumber: page.pageNumber,
            status: "pending" as const,
            title: "",
            content: "",
          },
    );
}

const TITLE_LINE = /^\s*(?:#{1,6}\s*)?\**\s*(?:العنوان|عنوان الصفحة|Title)\s*\**\s*[:：]\s*\**\s*(.+?)\s*\**\s*$/iu;

function cleanTitle(raw: string): string {
  return raw
    .replace(/[*_`#]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 110);
}

/**
 * Turns the raw model output for one page into { title, content }.
 * Tolerates code fences, a missing "العنوان:" line and chatty preambles.
 */
export function parsePageOutput(
  raw: string,
  pageNumber: number,
): { title: string; content: string } {
  let text = normalizeMath(raw).replace(/\r\n/g, "\n").trim();

  const fence = text.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i);
  if (fence) text = fence[1].trim();

  const lines = text.split("\n");
  let title = "";
  let titleIndex = -1;

  for (let i = 0; i < Math.min(lines.length, 6); i += 1) {
    const match = lines[i].match(TITLE_LINE);
    if (match) {
      title = cleanTitle(match[1]);
      titleIndex = i;
      break;
    }
  }

  let bodyLines: string[];
  if (titleIndex >= 0) {
    bodyLines = lines.slice(titleIndex + 1);
  } else {
    // No explicit title line: use a leading "# Title" if present, else the first heading text.
    const first = lines.findIndex((line) => /^#\s+\S/.test(line));
    if (first >= 0 && first < 4) {
      title = cleanTitle(lines[first].replace(/^#\s+/, ""));
      bodyLines = lines.slice(first + 1);
    } else {
      bodyLines = lines;
      // Drop a short conversational preamble before the first section.
      const firstSection = bodyLines.findIndex((line) => /^##\s+/.test(line));
      if (firstSection > 0 && firstSection <= 2) bodyLines = bodyLines.slice(firstSection);
    }
  }

  // Sections inside a card are level 3 so the card itself owns the heading hierarchy.
  const content = bodyLines
    .map((line) => line.replace(/^#{1,2}(\s+)/, "###$1"))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return {
    title: title || `صفحة ${pageNumber}`,
    content,
  };
}

/** Cleans a raw translation: strips code fences and chatty preambles, keeps Markdown as is. */
export function cleanTranslation(raw: string): string {
  let text = normalizeMath(raw).replace(/\r\n/g, "\n").trim();
  const fence = text.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i);
  if (fence) text = fence[1].trim();
  return text.replace(/\n{3,}/g, "\n\n").trim();
}

function firstSummaryLine(content: string): string {
  const match = content.match(/###\s*الخلاصة\s*\n+([\s\S]*?)(?:\n###|\n>|$)/);
  const source = match ? match[1] : content;
  return source
    .replace(/[#>*_`\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 260);
}

/** Compact digest of explained pages, used to generate exam questions. */
export function buildDigest(items: PageExplanation[], maxChars = 24_000): string {
  const lines: string[] = [];
  let used = 0;
  for (const item of items) {
    if (item.status !== "done") continue;
    const line = `ص ${item.pageNumber} — ${item.title}: ${firstSummaryLine(item.content)}`;
    if (used + line.length > maxChars) break;
    lines.push(line);
    used += line.length + 1;
  }
  return lines.join("\n");
}

/** Joined Markdown of all page cards, in page order (copy / download / chat context). */
export function buildExplanationMarkdown(
  items: PageExplanation[],
  quiz?: string,
): string {
  const blocks = items.map((item) => {
    const heading = `## 📄 صفحة ${item.pageNumber}${item.title && item.status === "done" ? ` — ${item.title}` : ""}`;
    switch (item.status) {
      case "done":
        return `${heading}\n\n${item.content}`;
      case "empty":
        return `${heading}\n\n_${EMPTY_PAGE_MESSAGE}_`;
      case "failed":
        return `${heading}\n\n_تعذّر شرح هذه الصفحة._`;
      default:
        return `${heading}\n\n_لم يُشرح بعد._`;
    }
  });

  const quizBlock = quiz?.trim() ? `\n\n---\n\n## أسئلة متوقعة للامتحان\n\n${quiz.trim()}` : "";
  return `${blocks.join("\n\n---\n\n")}${quizBlock}`;
}

/* ------------------------------------------------------------------ */
/*  اختيار الصفحات الأقرب لسؤال المحادثة                                */
/* ------------------------------------------------------------------ */

const STOP_WORDS = new Set([
  "ما", "ماذا", "هل", "كيف", "لماذا", "متى", "أين", "من", "في", "على", "عن", "إلى", "الى",
  "هذا", "هذه", "ذلك", "تلك", "التي", "الذي", "هو", "هي", "أو", "و", "ثم", "مع", "لي", "لنا",
  "the", "a", "an", "of", "to", "in", "is", "are", "and", "or", "what", "how", "why",
]);

function tokenize(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(/[ً-ٰٟـ]/g, "")
      .replace(/[أإآ]/g, "ا")
      .match(/[؀-ۿa-z0-9]{2,}/g) ?? []
  )
    .map((word) => word.replace(/^(وال|بال|كال|فال|لل|ال)/, ""))
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

/**
 * Picks the pages most relevant to the question (plus explicitly mentioned page numbers),
 * and returns them in page order within the character budget.
 */
export function selectRelevantPages(
  pages: ExtractedPage[],
  query: string,
  budget: number,
): ExtractedPage[] {
  const total = pages.reduce((sum, page) => sum + page.text.length + 20, 0);
  if (total <= budget) return pages;

  const queryTokens = new Set(tokenize(query));
  const mentioned = new Set<number>();
  for (const match of query.matchAll(/(?:صفحة|ص|page|slide|شريحة)\s*(\d{1,4})/giu)) {
    mentioned.add(Number(match[1]));
  }

  const scored = pages.map((page, index) => {
    const tokens = tokenize(page.text);
    let score = 0;
    if (queryTokens.size > 0) {
      const counts = new Map<string, number>();
      for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
      for (const token of queryTokens) {
        const hits = counts.get(token) ?? 0;
        if (hits) score += 1 + Math.log(1 + hits);
      }
    }
    if (mentioned.has(page.pageNumber)) score += 1000;
    return { page, index, score };
  });

  const chosen = new Set<number>();
  let used = 0;
  const add = (index: number) => {
    if (chosen.has(index)) return;
    const size = pages[index].text.length + 20;
    if (used + size > budget) return;
    chosen.add(index);
    used += size;
  };

  const ranked = [...scored].sort((a, b) => b.score - a.score);
  for (const item of ranked) {
    if (item.score <= 0) break;
    add(item.index);
    if (item.score >= 1000) {
      add(item.index - 1);
      add(item.index + 1);
    }
  }

  // Fallback / filler: keep the start of the document for general questions.
  if (chosen.size === 0) {
    for (let i = 0; i < pages.length; i += 1) add(i);
  }

  return [...chosen].sort((a, b) => a - b).map((index) => pages[index]);
}
