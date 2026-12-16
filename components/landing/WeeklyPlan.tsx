"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarCheck2, Loader2 } from "lucide-react";
import type { OpenOptions } from "@/components/shelf/BookStage";
import { listLectures, loadLecture, type LectureMeta } from "@/lib/library";
import { loadCatalog } from "@/lib/shelf/catalog";
import { todayKey, useShelfState } from "@/lib/shelf/store";
import type { CatalogBook, ShelfCatalog } from "@/lib/shelf/types";
import type { StudySession } from "@/lib/types";
import { buttonStyles } from "@/lib/ui";

interface WeeklyPlanProps {
  onOpenLecture: (session: StudySession) => void;
  onOpenBook: (book: CatalogBook, options?: OpenOptions) => void;
}

interface PlanTask {
  key: string;
  kind: "deck" | "lecture" | "book" | "quiz";
  title: string;
  detail: string;
  action: () => void | Promise<void>;
}

function dayLabel(key: string, index: number): string {
  if (index === 0) return "اليوم";
  if (index === 1) return "غدًا";
  const date = new Date(`${key}T12:00:00`);
  try {
    return new Intl.DateTimeFormat("ar-EG", { weekday: "short" }).format(date);
  } catch {
    return key;
  }
}

function shortDate(key: string): string {
  const date = new Date(`${key}T12:00:00`);
  try {
    return new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "short" }).format(date);
  } catch {
    return "";
  }
}

/**
 * «خطة هذا الأسبوع»: نظرة سريعة على المستحق من البطاقات (حسب جدول التكرار المتباعد)
 * وعلى المحاضرات والكتب التي لم تُكمل بعد، مع أزرار للانتقال مباشرة.
 * كل شيء يُحسب من بيانات هذا المتصفح (shelf store + IndexedDB) بلا خادم.
 */
export function WeeklyPlan({ onOpenLecture, onOpenBook }: WeeklyPlanProps) {
  const shelf = useShelfState();
  const [catalog, setCatalog] = useState<ShelfCatalog | null>(null);
  const [lectures, setLectures] = useState<LectureMeta[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([listLectures(), loadCatalog().catch(() => null)]).then(([lectureList, loadedCatalog]) => {
      if (!alive) return;
      setLectures(lectureList);
      setCatalog(loadedCatalog);
    });
    return () => {
      alive = false;
    };
  }, []);

  const dayKeys = useMemo(() => {
    const base = new Date();
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() + index);
      return todayKey(date);
    });
  }, []);

  const bookById = useMemo(
    () => new Map((catalog?.books ?? []).map((book) => [book.id, book])),
    [catalog],
  );

  // المستحق من البطاقات: لكل دفتر (كتاب أو محاضرة) عدد البطاقات التي حان موعدها.
  const decksDue = useMemo(() => {
    const now = Date.now();
    const result: Array<{ scope: string; count: number }> = [];
    for (const [scope, deck] of Object.entries(shelf.state.srs)) {
      let count = 0;
      for (const card of Object.values(deck)) {
        const due = Date.parse(card?.due ?? "");
        if (!Number.isFinite(due) || due <= now) count += 1;
      }
      if (count > 0) result.push({ scope, count });
    }
    return result.sort((a, b) => b.count - a.count);
  }, [shelf.state.srs]);

  // عدد البطاقات المستحقة لكل يوم من الأيام السبعة (المتأخرة تُحسب على اليوم).
  const dueByDay = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const day of dayKeys) counts[day] = 0;
    for (const deck of Object.values(shelf.state.srs)) {
      for (const card of Object.values(deck)) {
        const due = Date.parse(card?.due ?? "");
        if (!Number.isFinite(due)) continue;
        const key = todayKey(new Date(due));
        const target = key < dayKeys[0] ? dayKeys[0] : key;
        if (target in counts) counts[target] += 1;
      }
    }
    return counts;
  }, [shelf.state.srs, dayKeys]);

  const unfinishedLectures = useMemo(() => {
    return lectures
      .map((lecture) => {
        const read = shelf.state.progress[`lecture:${lecture.id}`]?.read.length ?? 0;
        return { lecture, read, remaining: Math.max(0, lecture.total - read) };
      })
      .filter((item) => item.remaining > 0 && item.lecture.total > 0)
      .sort((a, b) => b.lecture.updatedAt.localeCompare(a.lecture.updatedAt));
  }, [lectures, shelf.state.progress]);

  const unfinishedBooks = useMemo(() => {
    if (!catalog) return [];
    return catalog.books
      .map((book) => {
        const progress = shelf.state.progress[book.id];
        const read = progress?.read.length ?? 0;
        return { book, progress, read, remaining: Math.max(0, book.stats.pageCount - read) };
      })
      .filter((item) => Boolean(item.progress?.lastOpened) && item.remaining > 0)
      .sort((a, b) => (b.progress?.lastOpened ?? "").localeCompare(a.progress?.lastOpened ?? ""));
  }, [catalog, shelf.state.progress]);

  const weakQuizzes = useMemo(() => {
    if (!catalog) return [];
    return catalog.books
      .map((book) => ({ book, best: shelf.state.progress[book.id]?.quizBest }))
      .filter((item) => item.best && item.best.total > 0 && item.best.correct / item.best.total < 0.7)
      .sort(
        (a, b) =>
          a.best!.correct / Math.max(1, a.best!.total) - b.best!.correct / Math.max(1, b.best!.total),
      );
  }, [catalog, shelf.state.progress]);

  const openLectureById = async (id: string) => {
    setBusyId(`lecture:${id}`);
    try {
      const session = await loadLecture(id);
      if (session) onOpenLecture(session);
    } finally {
      setBusyId(null);
    }
  };

  const tasks: PlanTask[] = useMemo(() => {
    const list: PlanTask[] = [];

    for (const { scope, count } of decksDue) {
      if (scope.startsWith("book:")) {
        const book = bookById.get(scope.slice("book:".length));
        if (!book) continue;
        list.push({
          key: `deck:${scope}`,
          kind: "deck",
          title: `راجع ${count} بطاقة مستحقة من «${book.title}»`,
          detail: "بطاقات حان موعد مراجعتها حسب جدول التكرار المتباعد.",
          action: () => onOpenBook(book, { tab: "cards" }),
        });
      } else if (scope.startsWith("lecture:")) {
        const lecture = lectures.find((item) => `lecture:${item.id}` === scope);
        if (!lecture) continue;
        list.push({
          key: `deck:${scope}`,
          kind: "deck",
          title: `راجع ${count} بطاقة مستحقة من «${lecture.title}»`,
          detail: "بطاقات حان موعد مراجعتها حسب جدول التكرار المتباعد.",
          action: () => openLectureById(lecture.id),
        });
      }
    }

    for (const { lecture, remaining } of unfinishedLectures.slice(0, 3)) {
      list.push({
        key: `lecture:${lecture.id}`,
        kind: "lecture",
        title: `أكمل «${lecture.title}»`,
        detail: `باقي ${remaining} صفحة لم تُعلَّم كمنتهية.`,
        action: () => openLectureById(lecture.id),
      });
    }

    for (const { book, remaining } of unfinishedBooks.slice(0, 2)) {
      list.push({
        key: `book:${book.id}`,
        kind: "book",
        title: `أكمل «${book.title}»`,
        detail: `قرأت ${book.stats.pageCount - remaining} من ${book.stats.pageCount} صفحة.`,
        action: () => onOpenBook(book, { tab: "explanation" }),
      });
    }

    for (const { book, best } of weakQuizzes.slice(0, 2)) {
      list.push({
        key: `quiz:${book.id}`,
        kind: "quiz",
        title: `أعد اختبار «${book.title}»`,
        detail: `أفضل نتيجة سابقة ${best!.correct}/${best!.total} — جرّب مرة أخرى.`,
        action: () => onOpenBook(book, { tab: "exam" }),
      });
    }

    return list;
  }, [decksDue, unfinishedLectures, unfinishedBooks, weakQuizzes, bookById, lectures]);

  const hasAnything =
    tasks.length > 0 ||
    Object.keys(shelf.state.srs).length > 0 ||
    unfinishedLectures.length > 0 ||
    unfinishedBooks.length > 0;
  if (!hasAnything) return null;

  return (
    <section id="weekly-plan" aria-labelledby="weekly-plan-title" className="scroll-mt-20 border-t border-white/[0.12]">
      <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="weekly-plan-title" className="font-display text-balance text-[2.2rem] font-bold leading-[1.45] text-white sm:text-[2.8rem]">
              خطة هذا الأسبوع
            </h2>
            <p className="mt-1 max-w-2xl text-[15px] leading-8 text-slate-400">
              مبنية على تقدّمك في هذا المتصفح: بطاقات حان وقت مراجعتها، ومحاضرات وكتب لم تُكملها بعد.
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {dayKeys.map((key, index) => {
            const count = dueByDay[key] ?? 0;
            return (
              <div
                key={key}
                className={`rounded-xl border bg-sheet p-3 ${index === 0 ? "border-brand/50" : "border-white/10"}`}
                aria-label={`${dayLabel(key, index)}: ${count} بطاقة مستحقة`}
              >
                <p className={`text-[13px] ${index === 0 ? "font-semibold text-white" : "text-slate-400"}`}>
                  {dayLabel(key, index)}
                </p>
                <p className="mt-0.5 text-[12px] text-slate-500">{shortDate(key)}</p>
                <p className="mt-2 text-[20px] font-semibold leading-none text-white">
                  {count}
                  <span className="ms-1 text-[12.5px] font-normal text-slate-500">بطاقة</span>
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-5">
          <h3 className="mb-2 flex items-center gap-2 text-[16px] font-semibold text-white">
            <CalendarCheck2 className="h-4 w-4 text-brand" />
            مهام اليوم المقترحة
          </h3>
          {tasks.length === 0 ? (
            <p className="sheet p-5 text-[14.5px] leading-8 text-slate-400">
              ما في مهام معلّقة اليوم — علّم الصفحات التي تنهيها أو ابدأ كتابًا جديدًا من الرف.
            </p>
          ) : (
            <ul className="grid gap-2.5">
              {tasks.map((task) => (
                <li key={task.key} className="sheet flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium text-white">{task.title}</p>
                    <p className="mt-1 text-[13.5px] leading-7 text-slate-500">{task.detail}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void task.action()}
                    className={buttonStyles("secondary", "sm")}
                  >
                    {busyId !== null ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    افتح
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
