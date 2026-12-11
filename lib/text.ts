import type { ExtractedPage, TextLanguage } from "./types";

const ARABIC_LETTER = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g;
const LATIN_LETTER = /[A-Za-zÀ-ÖØ-öø-ÿ]/g;

export function detectLanguage(text: string): TextLanguage {
  const arabic = (text.match(ARABIC_LETTER) ?? []).length;
  const latin = (text.match(LATIN_LETTER) ?? []).length;
  if (arabic === 0 && latin === 0) return "other";
  if (arabic >= latin * 2 && arabic > 40) return "ar";
  if (latin >= arabic * 2 && latin > 40) return "en";
  if (arabic > 30 && latin > 30) return "mixed";
  return "other";
}

export const LANGUAGE_LABELS: Record<TextLanguage, string> = {
  ar: "العربية",
  en: "الإنجليزية",
  mixed: "عربي + إنجليزي",
  other: "لغة أخرى",
};

/** Builds the page-delimited plain text that is sent to the AI. */
export function buildDocumentText(pages: ExtractedPage[]): string {
  return pages
    .map(
      (page) =>
        `--- صفحة ${page.pageNumber} ---\n${page.text.trim() || "[لا يوجد نص قابل للاستخراج في هذه الصفحة]"}`,
    )
    .join("\n\n");
}

/**
 * Keeps the document within the model's context budget while preserving
 * coverage of all pages: each page gets a fair share of the character budget.
 */
export function clipDocumentText(
  text: string,
  maxChars: number,
): { text: string; truncated: boolean } {
  if (text.length <= maxChars) {
    return { text, truncated: false };
  }

  const note =
    "\n\n[ملاحظة: نص المحاضرة طويل، لذلك أُرسلت نسخة مختصرة تغطي جميع الصفحات تقريبًا. اذكر أن الشرح يغطي أهم ما ورد في الملف.]";

  const pageBlocks = text.split(/\n\n(?=--- صفحة \d+ ---)/);
  if (pageBlocks.length > 1) {
    const headerAllowance = pageBlocks.length * 40;
    const perPage = Math.max(
      260,
      Math.floor((maxChars - headerAllowance) / pageBlocks.length),
    );

    if (perPage >= 350) {
      const sampled = pageBlocks
        .map((block) => {
          if (block.length <= perPage) return block;
          return `${block.slice(0, perPage).trimEnd()}\n[…باقي هذه الصفحة مختصر…]`;
        })
        .join("\n\n");
      if (sampled.length <= maxChars + 200) {
        return { text: `${sampled}${note}`, truncated: true };
      }
    }

    let assembled = "";
    for (const block of pageBlocks) {
      if (assembled.length + block.length + 2 > maxChars) break;
      assembled += `${assembled ? "\n\n" : ""}${block}`;
    }
    return {
      text: `${assembled.trimEnd()}${note}`,
      truncated: true,
    };
  }

  const cut = text.slice(0, maxChars);
  const lastBreak = Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf("."));
  const safeCut = lastBreak > maxChars * 0.7 ? cut.slice(0, lastBreak) : cut;
  return { text: `${safeCut.trimEnd()}${note}`, truncated: true };
}

export function meaningfulLength(text: string): number {
  return text.replace(/\s+/g, "").length;
}
