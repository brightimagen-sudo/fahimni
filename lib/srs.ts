/**
 * تكرار متباعد خفيف (SM-2 مبسّط) لبطاقات المراجعة.
 * البيانات تُخزَّن في مخزن المتصفح (shelf store) وتُربط بمفتاح البطاقة (نصها الأمامي).
 */
export type SrsGrade = "again" | "hard" | "good" | "easy";

export interface SrsCardState {
  /** ISO date-time للمراجعة القادمة. */
  due: string;
  intervalDays: number;
  ease: number;
  /** عدد المراجعات الناجحة المتتالية. */
  reps: number;
  /** كم مرة فشل الطالب في البطاقة. */
  lapses: number;
  lastGrade?: SrsGrade;
  lastReviewed?: string;
}

const MIN_EASE = 1.3;
const MAX_EASE = 3.0;
const AGAIN_MINUTES = 10;

export function srsCardKey(card: { front: string }): string {
  return card.front.toLowerCase().replace(/\s+/g, " ").trim();
}

export function isSrsDue(state: SrsCardState | undefined, now = Date.now()): boolean {
  if (!state) return true;
  const due = Date.parse(state.due);
  return !Number.isFinite(due) || due <= now;
}

/** يعيد حالة البطاقة بعد تقييم الطالب: لم أعرفها / صعبة / عرفت / سهلة. */
export function reviewSrs(
  state: SrsCardState | undefined,
  grade: SrsGrade,
  now = Date.now(),
): SrsCardState {
  const current: SrsCardState = state ?? {
    due: new Date(now).toISOString(),
    intervalDays: 0,
    ease: 2.5,
    reps: 0,
    lapses: 0,
  };

  let ease = Number.isFinite(current.ease) ? current.ease : 2.5;
  let reps = current.reps || 0;
  let intervalDays = current.intervalDays || 0;
  let lapses = current.lapses || 0;

  if (grade === "again") {
    ease = Math.max(MIN_EASE, ease - 0.2);
    reps = 0;
    intervalDays = 0;
    lapses += 1;
    return {
      ...current,
      due: new Date(now + AGAIN_MINUTES * 60_000).toISOString(),
      intervalDays,
      ease,
      reps,
      lapses,
      lastGrade: grade,
      lastReviewed: new Date(now).toISOString(),
    };
  }

  if (grade === "hard") {
    ease = Math.max(MIN_EASE, ease - 0.05);
    intervalDays = reps === 0 ? 1 : Math.max(1, Math.round(intervalDays * 1.2));
    reps += 1;
  } else if (grade === "good") {
    if (reps === 0) intervalDays = 1;
    else if (reps === 1) intervalDays = 3;
    else intervalDays = Math.max(1, Math.round(intervalDays * ease));
    reps += 1;
  } else {
    ease = Math.min(MAX_EASE, ease + 0.15);
    intervalDays = reps === 0 ? 3 : Math.max(1, Math.round(intervalDays * ease * 1.3));
    reps += 1;
  }

  return {
    ...current,
    due: new Date(now + intervalDays * 86_400_000).toISOString(),
    intervalDays,
    ease,
    reps,
    lapses,
    lastGrade: grade,
    lastReviewed: new Date(now).toISOString(),
  };
}

export interface SrsSummary {
  total: number;
  /** بطاقات مستحقة الآن (تشمل الجديدة). */
  due: number;
  newCount: number;
  /** بطاقات استقرّت في جدولتها (فاصلتها 21 يومًا فأكثر). */
  mastered: number;
  nextDue: string | null;
}

export function summarizeSrs(
  cards: Array<{ front: string }>,
  deck: Record<string, SrsCardState> | undefined,
  now = Date.now(),
): SrsSummary {
  let due = 0;
  let newCount = 0;
  let mastered = 0;
  let nextDueMs: number | null = null;

  for (const card of cards) {
    const state = deck?.[srsCardKey(card)];
    if (!state) {
      due += 1;
      newCount += 1;
      continue;
    }
    if (isSrsDue(state, now)) due += 1;
    if (state.intervalDays >= 21) mastered += 1;
    const dueMs = Date.parse(state.due);
    if (Number.isFinite(dueMs) && dueMs > now) {
      nextDueMs = nextDueMs === null ? dueMs : Math.min(nextDueMs, dueMs);
    }
  }

  return {
    total: cards.length,
    due,
    newCount,
    mastered,
    nextDue: nextDueMs === null ? null : new Date(nextDueMs).toISOString(),
  };
}

/** وصف مختصر لموعد المراجعة القادم. */
export function formatDue(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const dayMs = 86_400_000;
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const days = Math.floor((date.getTime() - startOfToday.getTime()) / dayMs);
  if (days <= 0) {
    const time = date.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" });
    return date.getTime() <= now.getTime() ? "الآن" : `اليوم ${time}`;
  }
  if (days === 1) return "غدًا";
  if (days < 7) return `خلال ${days} أيام`;
  return date.toLocaleDateString("ar-EG", { day: "numeric", month: "long" });
}
