import { normalizeMath } from "./latex";
import { meaningfulLength, splitPageText } from "./text";
import type {
  ExamConfig,
  ExamQuestion,
  ExamQuestionType,
  ExtractedPage,
} from "./types";

export const TF_OPTIONS = ["صح", "خطأ"] as const;

export interface ExamChunk {
  pages: ExtractedPage[];
  firstPage: number;
  lastPage: number;
  chars: number;
  count: number;
}

const CHUNK_CHAR_BUDGET = 7_000;
const CHUNK_MAX_PAGES = 10;
const PAGE_CHAR_CAP = 4_500;

/**
 * Splits the selected pages into chunks small enough for one fast request each, and
 * distributes the requested number of questions over the chunks in proportion to their
 * content (largest-remainder), so the whole lecture is covered evenly.
 */
export function planExamChunks(pages: ExtractedPage[], config: ExamConfig): ExamChunk[] {
  // الصفحة الأطول من PAGE_CHAR_CAP تُقسَّم لأجزاء بدل أن يُقتطع آخرها بصمت؛ رقم الصفحة يبقى نفسه
  // حتى تُنسب الأسئلة إلى صفحتها الصحيحة.
  const usable = pages
    .filter(
      (page) =>
        page.pageNumber >= config.from &&
        page.pageNumber <= config.to &&
        meaningfulLength(page.text) >= 60,
    )
    .flatMap((page) =>
      splitPageText(page.text, PAGE_CHAR_CAP).map((text) => ({ pageNumber: page.pageNumber, text })),
    );

  const chunks: ExamChunk[] = [];
  let current: ExtractedPage[] = [];
  let chars = 0;

  const flush = () => {
    if (current.length === 0) return;
    chunks.push({
      pages: current,
      firstPage: current[0].pageNumber,
      lastPage: current[current.length - 1].pageNumber,
      chars,
      count: 0,
    });
    current = [];
    chars = 0;
  };

  for (const page of usable) {
    if (current.length > 0 && (chars + page.text.length > CHUNK_CHAR_BUDGET || current.length >= CHUNK_MAX_PAGES)) {
      flush();
    }
    current.push(page);
    chars += page.text.length;
  }
  flush();

  if (chunks.length === 0) return [];

  // Keep each request to ~8 questions or fewer: split the heaviest multi-page chunk until it holds.
  const neededChunks = Math.ceil(config.count / 8);
  while (chunks.length < neededChunks) {
    let idx = -1;
    let most = 0;
    chunks.forEach((chunk, i) => {
      if (chunk.pages.length >= 2 && chunk.chars > most) {
        most = chunk.chars;
        idx = i;
      }
    });
    if (idx < 0) break;
    const target = chunks[idx];
    const half = Math.ceil(target.pages.length / 2);
    const left = target.pages.slice(0, half);
    const right = target.pages.slice(half);
    const sum = (list: ExtractedPage[]) => list.reduce((t, page) => t + page.text.length, 0);
    chunks.splice(
      idx,
      1,
      { pages: left, firstPage: left[0].pageNumber, lastPage: left[left.length - 1].pageNumber, chars: sum(left), count: 0 },
      { pages: right, firstPage: right[0].pageNumber, lastPage: right[right.length - 1].pageNumber, chars: sum(right), count: 0 },
    );
  }

  // Never plan more chunks than questions: merge the thinnest neighbours first.
  while (chunks.length > config.count) {
    let best = 0;
    let bestChars = Infinity;
    for (let i = 0; i < chunks.length - 1; i += 1) {
      const sum = chunks[i].chars + chunks[i + 1].chars;
      if (sum < bestChars) {
        bestChars = sum;
        best = i;
      }
    }
    const a = chunks[best];
    const b = chunks[best + 1];
    chunks.splice(best, 2, {
      pages: [...a.pages, ...b.pages],
      firstPage: a.firstPage,
      lastPage: b.lastPage,
      chars: a.chars + b.chars,
      count: 0,
    });
  }

  const total = chunks.reduce((sum, chunk) => sum + chunk.chars, 0) || 1;
  const raw = chunks.map((chunk) => (chunk.chars / total) * config.count);
  const counts = raw.map((value) => Math.max(1, Math.floor(value)));
  let assigned = counts.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder);

  let cursor = 0;
  while (assigned < config.count) {
    counts[order[cursor % order.length].index] += 1;
    assigned += 1;
    cursor += 1;
  }
  while (assigned > config.count) {
    const index = counts.indexOf(Math.max(...counts));
    if (counts[index] <= 1) break;
    counts[index] -= 1;
    assigned -= 1;
  }

  return chunks.map((chunk, index) => ({ ...chunk, count: counts[index] }));
}

export function chunkText(chunk: ExamChunk): string {
  return chunk.pages
    .map((page) => `--- صفحة ${page.pageNumber} ---\n${page.text.trim()}`)
    .join("\n\n");
}

/* ------------------------------------------------------------------ */
/*  تحليل مخرجات النموذج                                               */
/* ------------------------------------------------------------------ */

function extractJson(raw: string): unknown {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) text = fence[1].trim();

  const tryParse = (value: string): unknown => {
    try {
      return JSON.parse(value);
    } catch {
      return undefined;
    }
  };

  const direct = tryParse(text);
  if (direct !== undefined) return direct;

  const objectStart = text.indexOf("{");
  const objectEnd = text.lastIndexOf("}");
  if (objectStart >= 0 && objectEnd > objectStart) {
    const parsed = tryParse(text.slice(objectStart, objectEnd + 1));
    if (parsed !== undefined) return parsed;
  }

  const arrayStart = text.indexOf("[");
  const arrayEnd = text.lastIndexOf("]");
  if (arrayStart >= 0 && arrayEnd > arrayStart) {
    const parsed = tryParse(text.slice(arrayStart, arrayEnd + 1));
    if (parsed !== undefined) return parsed;
  }

  // Truncated output: salvage the complete question objects before the cut.
  const questionsAt = text.indexOf('"questions"');
  if (questionsAt >= 0) {
    const bracket = text.indexOf("[", questionsAt);
    if (bracket >= 0) {
      const body = text.slice(bracket + 1);
      const items: unknown[] = [];
      let depth = 0;
      let start = -1;
      let inString = false;
      let escaped = false;
      for (let i = 0; i < body.length; i += 1) {
        const ch = body[i];
        if (inString) {
          if (escaped) escaped = false;
          else if (ch === "\\") escaped = true;
          else if (ch === '"') inString = false;
          continue;
        }
        if (ch === '"') inString = true;
        else if (ch === "{") {
          if (depth === 0) start = i;
          depth += 1;
        } else if (ch === "}") {
          depth -= 1;
          if (depth === 0 && start >= 0) {
            const parsed = tryParse(body.slice(start, i + 1));
            if (parsed !== undefined) items.push(parsed);
            start = -1;
          }
        }
      }
      if (items.length) return { questions: items };
    }
  }

  return undefined;
}

function clean(value: unknown, max = 900): string {
  return typeof value === "string" ? normalizeMath(value).replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const BAD_OPTION = /^(كل ما سبق|جميع ما سبق|لا شيء مما سبق|كلها صحيحة|all of the above|none of the above)/i;

export function parseExamResponse(
  raw: string,
  allowedTypes: ExamQuestionType[],
  pageRange: { first: number; last: number },
): ExamQuestion[] {
  const data = extractJson(raw);
  const list: unknown[] = Array.isArray(data)
    ? data
    : data && typeof data === "object" && Array.isArray((data as { questions?: unknown }).questions)
      ? ((data as { questions: unknown[] }).questions)
      : [];

  const questions: ExamQuestion[] = [];

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const q = item as Record<string, unknown>;
    const type = q.type === "mcq" || q.type === "tf" || q.type === "short" ? q.type : null;
    if (!type || !allowedTypes.includes(type)) continue;

    const question = clean(q.question, 700);
    if (question.length < 8) continue;

    const explanation = clean(q.explanation, 700);
    const rawPage = typeof q.page === "number" ? Math.round(q.page) : Number.parseInt(String(q.page ?? ""), 10);
    const page =
      Number.isFinite(rawPage) && rawPage >= pageRange.first && rawPage <= pageRange.last
        ? rawPage
        : pageRange.first;

    if (type === "mcq") {
      const correct = clean(q.correct ?? q.answer, 400);
      const distractors = Array.isArray(q.distractors)
        ? (q.distractors as unknown[]).map((d) => clean(d, 400)).filter(Boolean)
        : [];
      const unique = [...new Set(distractors.filter((d) => d !== correct && !BAD_OPTION.test(d)))].slice(0, 3);
      if (!correct || unique.length < 2 || BAD_OPTION.test(correct)) continue;
      const options = shuffle([correct, ...unique]);
      questions.push({
        id: "",
        type,
        question,
        options,
        answerIndex: options.indexOf(correct),
        answer: correct,
        explanation,
        page,
      });
    } else if (type === "tf") {
      const value =
        typeof q.answer === "boolean"
          ? q.answer
          : typeof q.answer === "string"
            ? /^(true|صح|صحيح|نعم)$/i.test(q.answer.trim())
            : null;
      if (value === null) continue;
      questions.push({
        id: "",
        type,
        question,
        options: [...TF_OPTIONS],
        answerIndex: value ? 0 : 1,
        answer: value ? TF_OPTIONS[0] : TF_OPTIONS[1],
        explanation,
        page,
      });
    } else {
      const answer = clean(q.answer, 700);
      if (answer.length < 2) continue;
      questions.push({
        id: "",
        type,
        question,
        options: [],
        answerIndex: -1,
        answer,
        explanation,
        page,
      });
    }
  }

  return questions;
}

function fingerprint(question: string): string {
  return question.replace(/[^؀-ۿa-zA-Z0-9]/g, "").toLowerCase().slice(0, 60);
}

/** Merges chunk results: removes near-duplicates, trims to the requested count, orders by page. */
export function mergeExam(groups: ExamQuestion[][], count: number): ExamQuestion[] {
  const seen = new Set<string>();
  const merged: ExamQuestion[] = [];

  // Round-robin so trimming never drops a whole region of the lecture.
  const depth = Math.max(0, ...groups.map((group) => group.length));
  for (let i = 0; i < depth; i += 1) {
    for (const group of groups) {
      const item = group[i];
      if (!item) continue;
      const key = fingerprint(item.question);
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }

  return merged
    .slice(0, count)
    .sort((a, b) => a.page - b.page)
    .map((question, index) => ({ ...question, id: `q${index + 1}` }));
}
