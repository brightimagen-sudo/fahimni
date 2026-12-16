"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { reviewSrs, type SrsCardState, type SrsGrade } from "@/lib/srs";

/**
 * كل ما يخص الطالب داخل المكتبة (المفضلة، التقدم، العلامات، الملاحظات، أيام المذاكرة)
 * يُحفظ في هذا المتصفح فقط عبر localStorage، ولا يُرسل إلى أي خادم.
 */
const KEY = "fahimni:shelf:v1";

export interface BookProgress {
  read: number[];
  lastPage?: number;
  lastOpened?: string;
  quizBest?: { correct: number; total: number };
  focusSeconds?: number;
}

export interface ShelfState {
  favorites: string[];
  progress: Record<string, BookProgress>;
  bookmarks: Record<string, number[]>;
  notes: Record<string, Record<string, string>>;
  /** أيام المذاكرة (YYYY-MM-DD) لحساب التتابع. */
  days: string[];
  fontScale: number;
  /** جدول التكرار المتباعد: معرّف الدفتر ← مفتاح البطاقة ← حالتها. */
  srs: Record<string, Record<string, SrsCardState>>;
}

const EMPTY: ShelfState = {
  favorites: [],
  progress: {},
  bookmarks: {},
  notes: {},
  days: [],
  fontScale: 1,
  srs: {},
};

let cache: ShelfState | null = null;
const listeners = new Set<() => void>();

function sanitize(raw: unknown): ShelfState {
  if (!raw || typeof raw !== "object") return EMPTY;
  const value = raw as Partial<ShelfState>;
  return {
    favorites: Array.isArray(value.favorites) ? value.favorites.filter((id) => typeof id === "string") : [],
    progress: value.progress && typeof value.progress === "object" ? value.progress : {},
    bookmarks: value.bookmarks && typeof value.bookmarks === "object" ? value.bookmarks : {},
    notes: value.notes && typeof value.notes === "object" ? value.notes : {},
    days: Array.isArray(value.days) ? value.days.filter((day) => typeof day === "string").slice(-90) : [],
    fontScale: typeof value.fontScale === "number" && value.fontScale >= 0.9 && value.fontScale <= 1.4 ? value.fontScale : 1,
    srs: value.srs && typeof value.srs === "object" ? value.srs : {},
  };
}

function read(): ShelfState {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(KEY);
    cache = raw ? sanitize(JSON.parse(raw)) : EMPTY;
  } catch {
    cache = EMPTY;
  }
  return cache;
}

function write(next: ShelfState): void {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // التخزين قد يكون محجوبًا (وضع التصفح الخاص): تبقى الحالة في الذاكرة فقط.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function update(mutator: (state: ShelfState) => ShelfState): void {
  write(mutator(read()));
}

export function todayKey(date = new Date()): string {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

/** عدد الأيام المتتالية التي ذاكر فيها الطالب (يشمل اليوم أو أمس). */
export function computeStreak(days: string[], now = new Date()): number {
  if (days.length === 0) return 0;
  const set = new Set(days);
  const cursor = new Date(now);
  if (!set.has(todayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (set.has(todayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

const SERVER_STATE = EMPTY;

export function useShelfState() {
  const state = useSyncExternalStore(subscribe, read, () => SERVER_STATE);

  const toggleFavorite = useCallback((id: string) => {
    update((current) => ({
      ...current,
      favorites: current.favorites.includes(id)
        ? current.favorites.filter((item) => item !== id)
        : [...current.favorites, id],
    }));
  }, []);

  const markStudyDay = useCallback(() => {
    update((current) => {
      const today = todayKey();
      if (current.days.includes(today)) return current;
      return { ...current, days: [...current.days, today].slice(-90) };
    });
  }, []);

  const touchBook = useCallback((id: string) => {
    update((current) => {
      const previous = current.progress[id] ?? { read: [] };
      return {
        ...current,
        progress: { ...current.progress, [id]: { ...previous, lastOpened: new Date().toISOString() } },
      };
    });
  }, []);

  const setLastPage = useCallback((id: string, page: number) => {
    update((current) => {
      const previous = current.progress[id] ?? { read: [] };
      if (previous.lastPage === page) return current;
      return { ...current, progress: { ...current.progress, [id]: { ...previous, lastPage: page } } };
    });
  }, []);

  const toggleRead = useCallback((id: string, page: number) => {
    update((current) => {
      const previous = current.progress[id] ?? { read: [] };
      const read = previous.read.includes(page)
        ? previous.read.filter((item) => item !== page)
        : [...previous.read, page].sort((a, b) => a - b);
      const days = current.days.includes(todayKey()) ? current.days : [...current.days, todayKey()].slice(-90);
      return { ...current, days, progress: { ...current.progress, [id]: { ...previous, read } } };
    });
  }, []);

  const toggleBookmark = useCallback((id: string, page: number) => {
    update((current) => {
      const list = current.bookmarks[id] ?? [];
      const next = list.includes(page) ? list.filter((item) => item !== page) : [...list, page].sort((a, b) => a - b);
      return { ...current, bookmarks: { ...current.bookmarks, [id]: next } };
    });
  }, []);

  const setNote = useCallback((id: string, page: number, text: string) => {
    update((current) => {
      const book = { ...(current.notes[id] ?? {}) };
      if (text.trim()) book[String(page)] = text;
      else delete book[String(page)];
      return { ...current, notes: { ...current.notes, [id]: book } };
    });
  }, []);

  const recordQuiz = useCallback((id: string, correct: number, total: number) => {
    update((current) => {
      const previous = current.progress[id] ?? { read: [] };
      const best = previous.quizBest;
      const better = !best || correct / Math.max(total, 1) > best.correct / Math.max(best.total, 1);
      const days = current.days.includes(todayKey()) ? current.days : [...current.days, todayKey()].slice(-90);
      return {
        ...current,
        days,
        progress: {
          ...current.progress,
          [id]: { ...previous, quizBest: better ? { correct, total } : best },
        },
      };
    });
  }, []);

  const addFocusSeconds = useCallback((id: string, seconds: number) => {
    update((current) => {
      const previous = current.progress[id] ?? { read: [] };
      const days = current.days.includes(todayKey()) ? current.days : [...current.days, todayKey()].slice(-90);
      return {
        ...current,
        days,
        progress: { ...current.progress, [id]: { ...previous, focusSeconds: (previous.focusSeconds ?? 0) + seconds } },
      };
    });
  }, []);

  const setFontScale = useCallback((scale: number) => {
    update((current) => ({ ...current, fontScale: scale }));
  }, []);

  const reviewCard = useCallback((scopeId: string, cardKey: string, grade: SrsGrade) => {
    update((current) => {
      const deck = current.srs[scopeId] ?? {};
      const next = reviewSrs(deck[cardKey], grade, Date.now());
      const days = current.days.includes(todayKey())
        ? current.days
        : [...current.days, todayKey()].slice(-90);
      return {
        ...current,
        days,
        srs: { ...current.srs, [scopeId]: { ...deck, [cardKey]: next } },
      };
    });
  }, []);

  const resetSrs = useCallback((scopeId: string) => {
    update((current) => {
      if (!(scopeId in current.srs)) return current;
      const next = { ...current.srs };
      delete next[scopeId];
      return { ...current, srs: next };
    });
  }, []);

  const streak = useMemo(() => computeStreak(state.days), [state.days]);

  return {
    state,
    streak,
    toggleFavorite,
    markStudyDay,
    touchBook,
    setLastPage,
    toggleRead,
    toggleBookmark,
    setNote,
    recordQuiz,
    addFocusSeconds,
    setFontScale,
    reviewCard,
    resetSrs,
  };
}

export type ShelfStore = ReturnType<typeof useShelfState>;

export function bookProgressPercent(progress: BookProgress | undefined, pageCount: number): number {
  if (!progress || pageCount <= 0) return 0;
  return Math.min(100, Math.round((progress.read.length / pageCount) * 100));
}
