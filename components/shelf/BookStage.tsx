"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { motion } from "framer-motion";
import {
  BookMarked,
  Check,
  Clock,
  FileText,
  GraduationCap,
  Languages,
  Link2,
  ListChecks,
  Loader2,
  Play,
  RotateCcw,
  Star,
  X,
} from "lucide-react";
import { Book3D, type BookDims } from "./Book3D";
import { ChatBar, type ChatContextPayload, type ChatTurn } from "@/components/workspace/ChatBar";
import { bookToSession, loadBook } from "@/lib/shelf/catalog";
import { buildBookChatContext } from "@/lib/shelf/chatContext";
import { bookProgressPercent, type ShelfStore } from "@/lib/shelf/store";
import type { BookFile, CatalogBook, ShelfCategory } from "@/lib/shelf/types";
import { translationLanguageLabel } from "@/lib/prompts";
import { buttonStyles } from "@/lib/ui";
import { cn, copyToClipboard } from "@/lib/utils";

export interface OpenOptions {
  tab?: "summary" | "explanation" | "translation" | "glossary" | "cards" | "exam" | "notes" | "source";
  page?: number;
}

interface BookStageProps {
  book: CatalogBook;
  category?: ShelfCategory;
  store: ShelfStore;
  scale: number;
  onOpen: (book: CatalogBook, options?: OpenOptions) => void;
  onClose: () => void;
}

const sessionCache = new WeakMap<BookFile, ReturnType<typeof bookToSession>>();

function sessionFor(file: BookFile) {
  let session = sessionCache.get(file);
  if (!session) {
    session = bookToSession(file);
    sessionCache.set(file, session);
  }
  return session;
}

export const GENERIC_BOOK_QUESTIONS = [
  "لخّص لي هذا الكتاب في نقاط قصيرة",
  "ما أهم ما قد يأتي في الامتحان من هذا الكتاب؟",
  "اشرح لي أصعب فكرة فيه بمثال بسيط",
  "من أين أبدأ المذاكرة وبأي ترتيب؟",
];

export function BookStage({ book, category, store, scale, onOpen, onClose }: BookStageProps) {
  const [file, setFile] = useState<BookFile | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const frame = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    setFile(null);
    setLoadError(false);
    loadBook(book.file)
      .then((loaded) => alive && setFile(loaded))
      .catch(() => alive && setLoadError(true));
    return () => {
      alive = false;
    };
  }, [book.file]);

  const progress = store.state.progress[book.id];
  const percent = bookProgressPercent(progress, book.stats.pageCount);
  const favorite = store.state.favorites.includes(book.id);

  const dims: BookDims = useMemo(
    () => ({ h: Math.round(300 * scale), t: Math.round(66 * scale), w: Math.round(212 * scale) }),
    [scale],
  );

  const resolveContext = useCallback(
    async (question: string, history: ChatTurn[]): Promise<ChatContextPayload> => {
      const loaded = file ?? (await loadBook(book.file));
      return buildBookChatContext(loaded, sessionFor(loaded), question, history);
    },
    [book.file, file],
  );

  const questions = useMemo(
    () => [...book.suggestedQuestions.slice(0, 4), ...GENERIC_BOOK_QUESTIONS].filter((q, i, all) => all.indexOf(q) === i).slice(0, 6),
    [book.suggestedQuestions],
  );

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    const rect = event.currentTarget.getBoundingClientRect();
    const dx = (event.clientX - rect.left) / rect.width - 0.5;
    const dy = (event.clientY - rect.top) / rect.height - 0.5;
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => setTilt({ x: -dy * 14, y: dx * 26 }));
  };
  const resetTilt = () => {
    if (frame.current) cancelAnimationFrame(frame.current);
    setTilt({ x: 0, y: 0 });
  };

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}?book=${encodeURIComponent(book.id)}#shelf`;
    const ok = await copyToClipboard(url);
    setCopied(ok);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const hasProgress = (progress?.read.length ?? 0) > 0 || Boolean(progress?.lastPage);
  const startPage = progress?.lastPage;

  const stats: Array<{ icon: typeof FileText; value: string; label: string }> = [
    { icon: FileText, value: String(book.stats.pageCount), label: "صفحة" },
    { icon: ListChecks, value: String(book.stats.glossaryCount), label: "مصطلحًا" },
    { icon: GraduationCap, value: String(book.stats.quizCount), label: "سؤال جاهز" },
    { icon: Clock, value: `${book.stats.readingMinutes}`, label: "دقيقة قراءة" },
  ];

  return (
    <motion.section
      id="book-stage"
      key={book.id}
      aria-label={`تفاصيل كتاب ${book.title}`}
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.45, ease: [0.22, 0.9, 0.24, 1] }}
      className="mt-8 scroll-mt-24"
    >
      <div className="sheet relative overflow-hidden">
        <button
          type="button"
          onClick={onClose}
          className="focus-ring absolute end-3 top-3 z-10 inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-[13px] text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
          aria-label="أعد الكتاب إلى الرف"
        >
          <X className="h-4 w-4" />
          <span className="hidden sm:inline">أعده إلى الرف</span>
        </button>

        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,17.5rem)_minmax(0,1fr)] lg:gap-10">
          <div className="flex flex-col items-center">
            <div
              className="stage-cover relative grid w-full place-items-center rounded-md bg-gradient-to-b from-[#1d2745] to-[#131b33] px-4 py-7"
              style={{ minHeight: dims.h + 64 }}
              onPointerMove={onPointerMove}
              onPointerLeave={resetTilt}
              data-testid="stage-cover"
            >
              <Book3D book={book} dims={dims} pose="cover" favorite={favorite} tiltX={tilt.x} tiltY={tilt.y} progress={percent} />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-5 h-4 w-3/5 rounded-[50%] bg-black/45 blur-md"
              />
            </div>

            <div className="mt-4 flex w-full items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => store.toggleFavorite(book.id)}
                aria-pressed={favorite}
                className={buttonStyles("secondary", "sm", favorite ? "border-gold/60 bg-marker/60" : "")}
              >
                <Star className={cn("h-4 w-4", favorite && "fill-[#E0A800] text-[#B45309]")} />
                {favorite ? "في المفضلة" : "أضف للمفضلة"}
              </button>
              <button type="button" onClick={share} className={buttonStyles("secondary", "sm")}>
                {copied ? <Check className="h-4 w-4 text-tick" /> : <Link2 className="h-4 w-4" />}
                {copied ? "نُسخ الرابط" : "انسخ الرابط"}
              </button>
            </div>
          </div>

          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-slate-500">
              <span className="rounded bg-marker px-2 py-0.5 font-medium text-[#111B34]">{book.subject}</span>
              {category ? <span>{category.title}</span> : null}
              {book.level ? <span>· {book.level}</span> : null}
              {book.semester ? <span>· {book.semester}</span> : null}
              {book.sample ? <span className="rounded border border-gold/50 px-1.5 text-[12px] text-gold-light">نموذج تجريبي</span> : null}
            </p>

            <h3 className="font-display mt-2 text-balance text-[2rem] font-bold leading-[1.45] text-white sm:text-[2.4rem]" dir="auto">
              {book.title}
            </h3>
            {book.titleEn ? (
              <p className="mt-0.5 text-[15px] text-slate-500" dir="ltr" style={{ textAlign: "start" }}>
                {book.titleEn}
              </p>
            ) : null}

            <p className="mt-4 max-w-2xl text-[15.5px] leading-9 text-slate-300">{book.description}</p>

            {book.outcomes.length > 0 ? (
              <div className="mt-5">
                <h4 className="text-[14px] font-semibold text-slate-200">ماذا ستتعلم</h4>
                <ul className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                  {book.outcomes.slice(0, 6).map((outcome) => (
                    <li key={outcome} className="flex items-start gap-2 text-[14.5px] leading-7 text-slate-300">
                      <Check className="mt-1.5 h-3.5 w-3.5 shrink-0 text-tick" />
                      {outcome}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <dl className="mt-5 flex flex-wrap gap-x-7 gap-y-3 border-y border-dashed border-white/[0.18] py-3.5">
              {stats.map((item) => (
                <div key={item.label} className="flex items-center gap-2">
                  <item.icon className="h-4 w-4 text-slate-500" />
                  <dt className="sr-only">{item.label}</dt>
                  <dd className="text-[14px] text-slate-400">
                    <span className="font-display text-[1.25rem] font-bold text-white">{item.value}</span> {item.label}
                  </dd>
                </div>
              ))}
              {book.stats.translationLangs.length > 0 ? (
                <div className="flex items-center gap-2">
                  <Languages className="h-4 w-4 text-slate-500" />
                  <dd className="text-[14px] text-slate-400">
                    ترجمة جاهزة: {book.stats.translationLangs.map((code) => translationLanguageLabel(code)).join("، ")}
                  </dd>
                </div>
              ) : null}
            </dl>

            {hasProgress ? (
              <div className="mt-4" aria-label="تقدمك في الكتاب">
                <div className="flex items-center justify-between text-[13.5px] text-slate-500">
                  <span>
                    أنهيت {progress?.read.length ?? 0} من {book.stats.pageCount} صفحة
                    {progress?.quizBest ? ` · أفضل اختبار ${progress.quizBest.correct}/${progress.quizBest.total}` : ""}
                  </span>
                  <span className="font-display text-[1.05rem]" dir="ltr">{percent}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.1]">
                  <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${percent}%` }} />
                </div>
              </div>
            ) : null}

            <div className="mt-5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpen(book, { tab: "explanation", page: startPage })}
                className={buttonStyles("primary", "md")}
                data-testid="open-book"
              >
                {hasProgress && startPage ? <RotateCcw className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {hasProgress && startPage ? `أكمل من الصفحة ${startPage}` : "ابدأ المذاكرة"}
              </button>
              <button type="button" onClick={() => onOpen(book, { tab: "summary" })} className={buttonStyles("secondary", "md")}>
                <BookMarked className="h-4 w-4" />
                ملخص الكتاب
              </button>
              {book.stats.quizCount > 0 ? (
                <button type="button" onClick={() => onOpen(book, { tab: "exam" })} className={buttonStyles("secondary", "md")}>
                  <GraduationCap className="h-4 w-4" />
                  اختبر نفسك
                </button>
              ) : null}
              {loadError ? (
                <span className="text-[13px] text-pen-dark">تعذّر تحميل محتوى الكتاب. تحقق من الاتصال ثم أعد فتحه.</span>
              ) : !file ? (
                <span className="inline-flex items-center gap-1.5 text-[13px] text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  نجهّز الكتاب…
                </span>
              ) : null}
            </div>

            {book.tags.length > 0 ? (
              <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="وسوم الكتاب">
                {book.tags.slice(0, 8).map((tag) => (
                  <li key={tag} className="rounded-md border border-white/[0.16] px-2 py-0.5 text-[12.5px] text-slate-500">
                    {tag}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      </div>

      {/* الشات يظهر تحت الكتاب مباشرة */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25, duration: 0.45, ease: [0.22, 0.9, 0.24, 1] }}
        className="mt-4"
      >
        <ChatBar
          key={book.id}
          variant="inline"
          storageKey={`book:${book.id}`}
          resolveContext={resolveContext}
          suggestions={questions}
          title={`اسأل عن «${book.title}»`}
          subtitle="مساعد يقرأ هذا الكتاب ويجيبك منه، مع رقم الصفحة"
          welcome="اسألني أي شيء عن هذا الكتاب: فكرة غامضة، الفرق بين مفهومين، أو ما قد يأتي في الامتحان. أجيبك من صفحاته وأذكر رقم الصفحة."
          placeholder={`اسأل عن ${book.subject}…`}
          footerLabel={book.title}
          loadingLabel="أقرأ الكتاب…"
        />
      </motion.div>
    </motion.section>
  );
}
