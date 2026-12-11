import type { PageExplanation } from "./types";

export interface Flashcard {
  id: string;
  /** English term when the explanation gives one, else the Arabic term. */
  front: string;
  /** Arabic term (may equal front when no English term exists). */
  term: string;
  meaning: string;
  page: number;
}

const TERM_LINE = /^\s*[-*]\s*\*\*(.+?)\*\*\s*[:：]\s*(.+)$/;

function stripMarkup(text: string): string {
  return text.replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();
}

/** Builds review cards from the "المصطلحات" section of every explained page. */
export function buildFlashcards(items: PageExplanation[]): Flashcard[] {
  const cards: Flashcard[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (item.status !== "done") continue;
    const start = item.content.search(/###\s*المصطلحات/);
    if (start < 0) continue;
    const rest = item.content.slice(start).split("\n").slice(1);

    for (const line of rest) {
      if (/^###\s/.test(line) || /^\s*>/.test(line)) break;
      const match = line.match(TERM_LINE);
      if (!match) continue;

      const rawTerm = stripMarkup(match[1]);
      const english = rawTerm.match(/\(([^()]*[A-Za-z][^()]*)\)\s*$/);
      const arabic = english ? rawTerm.slice(0, english.index).trim() : rawTerm;
      const front = english ? english[1].trim() : rawTerm;
      const key = front.toLowerCase();
      if (seen.has(key) || front.length < 2) continue;
      seen.add(key);

      cards.push({
        id: `c${item.pageNumber}-${cards.length}`,
        front,
        term: arabic || front,
        meaning: stripMarkup(match[2]),
        page: item.pageNumber,
      });
    }
  }

  return cards;
}

/** Tab-separated text Anki imports directly: front, back, page tag. */
export function cardsToAnki(cards: Flashcard[]): string {
  return cards
    .map((card) => {
      const back = card.term === card.front ? card.meaning : `${card.term} — ${card.meaning}`;
      return [card.front, back, `page-${card.page}`].map((cell) => cell.replace(/[\t\n]+/g, " ")).join("\t");
    })
    .join("\n");
}
