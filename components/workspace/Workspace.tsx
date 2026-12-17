"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ALargeSmall, ArrowRight, Copy, Download, FileDown, FileText, Printer, RotateCcw, Share2, X } from "lucide-react";
import { Brand } from "@/components/ui/Brand";
import { Toast, type ToastTone } from "@/components/ui/Toast";
import { canUsePointService, useEntitlement } from "@/components/access/EntitlementContext";
import { PointsButton } from "@/components/points/PointsButton";
import { PointsTracker } from "@/components/points/PointsTracker";
import { FriendsButton } from "@/components/friends/FriendsButton";
import { ExplanationView } from "./ExplanationView";
import { TranslationView } from "./TranslationView";
import { ExamView } from "./ExamView";
import { FlashcardsView } from "./FlashcardsView";
import { SourcePanel } from "./SourcePanel";
import { BilingualSheet, type ExportOptions } from "./BilingualSheet";
import { ChatBar, type ChatContextPayload, type ChatTurn } from "./ChatBar";
import { BookPageTools } from "./BookPageTools";
import { BookSummaryView } from "./BookSummaryView";
import { GlossaryView } from "./GlossaryView";
import { NotesView } from "./NotesView";
import { FocusTimer } from "./FocusTimer";
import { bookGlossary, bookQuiz, bookTranslations } from "@/lib/shelf/catalog";
import { buildBookChatContext } from "@/lib/shelf/chatContext";
import { bookProgressPercent, useShelfState } from "@/lib/shelf/store";
import type { BookFile } from "@/lib/shelf/types";
import { usePageExplanations } from "@/lib/usePageExplanations";
import { buildDigest, buildExplanationMarkdown } from "@/lib/pages";
import { buildDocxBlob } from "@/lib/docx";
import { lectureId, saveLecture } from "@/lib/library";
import type { PageExplanation, StudySession } from "@/lib/types";
import { buildNotesMarkdown, copyToClipboard, downloadTextFile, safeFileName } from "@/lib/utils";
import { buttonStyles } from "@/lib/ui";
import { cn } from "@/lib/utils";

export type WorkspaceTab = "summary" | "explanation" | "translation" | "glossary" | "cards" | "exam" | "notes" | "source";

const TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "explanation", label: "الشرح" },
  { id: "translation", label: "الترجمة" },
  { id: "cards", label: "بطاقات المراجعة" },
  { id: "exam", label: "الامتحان" },
  { id: "source", label: "النص الأصلي" },
];

const BOOK_TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "summary", label: "الملخص" },
  { id: "explanation", label: "الشرح" },
  { id: "translation", label: "الترجمة" },
  { id: "glossary", label: "المصطلحات" },
  { id: "cards", label: "البطاقات" },
  { id: "exam", label: "الاختبار" },
  { id: "notes", label: "ملاحظاتي" },
  { id: "source", label: "النص الأصلي" },
];

const FONT_STEPS = [1, 1.12, 1.26];

/** وضع الكتاب: محتوى جاهز من المكتبة بدل محاضرة مرفوعة. */
export interface BookReaderProps {
  file: BookFile;
  initialTab?: WorkspaceTab;
  initialPage?: number;
  onBack: () => void;
}

interface WorkspaceProps {
  session: StudySession;
  onReset: () => void;
  book?: BookReaderProps;
}

export function Workspace({ session: initialSession, onReset, book }: WorkspaceProps) {
  const entitlement = useEntitlement();
  const allowExplain = canUsePointService(entitlement, "explain");
  const allowSummary = canUsePointService(entitlement, "summary");
  const allowTranslation = canUsePointService(entitlement, "translation");
  const allowExam = canUsePointService(entitlement, "exam");
  const allowChat = canUsePointService(entitlement, "chat");
  const explainSelected = initialSession.mode === "exam" ? allowSummary : allowExplain;
  const allowCards = allowExplain || allowSummary;
  const autoExplain = Boolean(book) || explainSelected;

  const pagesState = usePageExplanations(initialSession, book?.file.overview, { auto: autoExplain });
  const shelf = useShelfState();
  const tabs = useMemo(() => {
    if (book) return BOOK_TABS;
    if (entitlement.mode === "full") return TABS;
    return TABS.filter((item) => {
      if (item.id === "explanation") return explainSelected;
      if (item.id === "translation") return allowTranslation;
      if (item.id === "cards") return allowCards;
      if (item.id === "exam") return allowExam;
      return item.id === "source";
    });
  }, [book, entitlement.mode, explainSelected, allowTranslation, allowCards, allowExam]);
  const bookId = book?.file.meta.id ?? "";
  /** مفتاح ثابت للمحاضرة المرفوعة (نفس التبويب/الملف/النطاق => نفس المعرّف) لتتبّع التقدم والبطاقات والدردشة. */
  const lectureKey = useMemo(() => `lecture:${lectureId(initialSession)}`, [initialSession]);
  const progressKey = book ? bookId : lectureKey;
  const srsScope = book ? `book:${bookId}` : lectureKey;
  const [askRequest, setAskRequest] = useState<{ id: number; question: string } | null>(null);
  const askPage = useCallback((page: number) => {
    setAskRequest({
      id: Date.now(),
      question: `اشرح لي صفحة ${page} بالتفصيل أكثر: أهم الأفكار، لماذا هي مهمة، ومثال يوضّحها.`,
    });
  }, []);

  // The live session: page cards fill in progressively; copy, download and chat read from here.
  const session = useMemo<StudySession>(
    () => ({
      ...initialSession,
      pageExplanations: pagesState.items,
      explanation: buildExplanationMarkdown(pagesState.items),
    }),
    [initialSession, pagesState.items],
  );

  // Autosave to the personal library (debounced) so closing the tab never loses the explanation.
  useEffect(() => {
    if (book) return; // الكتب ثابتة في المكتبة، لا تُحفظ نسخة منها في «محاضراتي»
    if (!pagesState.items.some((item) => item.status === "done")) return;
    const timer = window.setTimeout(() => void saveLecture(session), 1500);
    return () => window.clearTimeout(timer);
  }, [session, pagesState.items, book]);

  // علامة «يدرس الآن» لأصدقائك: Workspace مفتوح = داخل محاضرة أو كتاب.
  useEffect(() => {
    document.documentElement.setAttribute("data-fahimni-studying", "1");
    window.dispatchEvent(new Event("fahimni:study-state"));
    return () => {
      document.documentElement.removeAttribute("data-fahimni-studying");
      window.dispatchEvent(new Event("fahimni:study-state"));
    };
  }, []);

  const [tab, setTab] = useState<WorkspaceTab>(() => {
    const preferred = book?.initialTab ?? "explanation";
    return tabs.some((item) => item.id === preferred) ? preferred : tabs[0]?.id ?? "explanation";
  });
  const [examResult, setExamResult] = useState<{ correct: number; total: number } | null>(null);
  const [printSignal, setPrintSignal] = useState(0);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [translations, setTranslations] = useState<PageExplanation[]>([]);
  const [showExport, setShowExport] = useState(false);
  const [exportOptions, setExportOptions] = useState<ExportOptions>({ original: true, translation: true });
  const [exporting, setExporting] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);

  const title = session.fileName.replace(/\.pdf$/i, "");
  const selectedPageCount = session.selectedTo - session.selectedFrom + 1;

  const notify = useCallback((message: string, tone: ToastTone = "success") => {
    setToast({ message, tone });
  }, []);
  const closeToast = useCallback(() => setToast(null), []);

  const readyTranslations = useMemo(
    () => (book ? bookTranslations(book.file, initialSession) : undefined),
    [book, initialSession],
  );
  const hasReadyTranslations = Boolean(readyTranslations && Object.keys(readyTranslations).length > 0);
  const quiz = useMemo(() => (book ? bookQuiz(book.file) : undefined), [book]);
  const glossary = useMemo(() => (book ? bookGlossary(book.file, pagesState.items) : undefined), [book, pagesState.items]);

  // سجّل يوم المذاكرة وآخر فتح للكتاب
  useEffect(() => {
    if (!book) return;
    shelf.touchBook(bookId);
    shelf.markStudyDay();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  const goToPage = useCallback((page: number) => {
    setTab("explanation");
    window.setTimeout(() => {
      document.getElementById(`page-${page}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
  }, []);

  useEffect(() => {
    if (book?.initialPage && (book.initialTab ?? "explanation") === "explanation") {
      const timer = window.setTimeout(() => goToPage(book.initialPage as number), 350);
      return () => window.clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resolveBookChat = useCallback(
    (question: string, history: ChatTurn[]): ChatContextPayload =>
      buildBookChatContext(book!.file, session, question, history),
    [book, session],
  );

  const percent = bookProgressPercent(
    shelf.state.progress[progressKey],
    book ? book.file.pages.length : selectedPageCount,
  );
  const fontScale = shelf.state.fontScale;
  const readPages = book ? undefined : (shelf.state.progress[progressKey]?.read ?? []);
  const cycleFont = () => {
    const next = FONT_STEPS[(FONT_STEPS.findIndex((step) => Math.abs(step - fontScale) < 0.01) + 1) % FONT_STEPS.length];
    shelf.setFontScale(next);
  };

  useEffect(() => {
    if (!showResetConfirm) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setShowResetConfirm(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showResetConfirm]);

  const handleCopy = async () => {
    const ok = await copyToClipboard(buildNotesMarkdown(session));
    notify(
      ok ? "نُسخ الشرح كاملًا" : "تعذّر النسخ من المتصفح. جرّب تنزيل الملف.",
      ok ? "success" : "error",
    );
  };

  const handleDownload = () => {
    downloadTextFile(`${safeFileName(title || "fahimni-notes")}-fahimni.md`, buildNotesMarkdown(session));
    notify("نُزّل الشرح ملف Markdown");
  };

  const handleWordDownload = async () => {
    setExportingWord(true);
    try {
      const blob = await buildDocxBlob(buildNotesMarkdown(session));
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${safeFileName(title || "fahimni-notes")}-fahimni.docx`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      notify("نُزّل ملخصك ملف Word (.docx)");
    } catch {
      notify("تعذّر إنشاء ملف Word. جرّب تنزيل Markdown بدلًا منه.", "error");
    } finally {
      setExportingWord(false);
    }
  };

  const handleShare = async () => {
    const digest = buildDigest(pagesState.items, 700);
    const link = book
      ? `${window.location.origin}/?book=${encodeURIComponent(bookId)}#shelf`
      : window.location.origin;
    const shareTitle = `${title} — فَهِّمني`;
    const shareText = [shareTitle, digest].filter(Boolean).join("\n\n");
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: shareTitle, text: shareText, url: link });
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    const ok = await copyToClipboard(`${shareText}\n\n${link}`);
    notify(
      ok ? "نُسخ ملخص المشاركة مع الرابط" : "تعذّر النسخ من المتصفح. جرّب تنزيل الملاحظات.",
      ok ? "success" : "error",
    );
  };

  // إشعار عند اكتمال الشرح: Toast دائمًا، وإشعار المتصفح إن كان مسموحًا، وعنوان التبويب إن كان مخفيًا.
  const wasRunningRef = useRef(pagesState.running);
  const completionNotifiedRef = useRef(false);
  useEffect(() => {
    const wasRunning = wasRunningRef.current;
    wasRunningRef.current = pagesState.running;
    if (pagesState.running) {
      completionNotifiedRef.current = false;
      return;
    }
    if (!wasRunning || completionNotifiedRef.current) return;
    if (pagesState.total === 0 || pagesState.doneCount !== pagesState.total) return;
    completionNotifiedRef.current = true;
    notify(`اكتمل الشرح: ${pagesState.total} صفحة — بالتوفيق!`);
    const body = `اكتمل شرح «${title}» — ${pagesState.total} صفحة`;
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification("فَهِّمني", { body, icon: "/icon.svg" });
      } else if (document.hidden) {
        const previousTitle = document.title;
        document.title = `✓ اكتمل الشرح — ${title}`;
        window.addEventListener("focus", () => { document.title = previousTitle; }, { once: true });
      }
    } catch {
      /* الإشعار اختياري */
    }
  }, [pagesState.running, pagesState.doneCount, pagesState.total, title, notify]);

  const handlePrint = () => {
    setPrintSignal((value) => value + 1);
    window.setTimeout(() => window.print(), 450);
  };

  // Bilingual notes PDF: render the print-only sheet, hide everything else, print, then clean up.
  useEffect(() => {
    if (!exporting) return;
    document.body.classList.add("bilingual-export");
    const cleanup = () => {
      document.body.classList.remove("bilingual-export");
      setExporting(false);
    };
    window.addEventListener("afterprint", cleanup, { once: true });
    const timer = window.setTimeout(() => window.print(), 600);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", cleanup);
      document.body.classList.remove("bilingual-export");
    };
  }, [exporting]);

  const panelClass = (id: WorkspaceTab) => (tab === id ? "block" : "hidden");

  return (
    <div className="workspace-root relative min-h-dvh" style={{ ["--md-scale" as string]: book ? fontScale : 1 }}>
      <header className="no-print sticky top-0 z-40 border-b border-white/[0.12] bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-4">
            {book ? (
              <button type="button" onClick={book.onBack} className={buttonStyles("secondary", "sm", "px-3")} data-testid="back-to-shelf">
                <ArrowRight className="h-4 w-4" />
                المكتبة
              </button>
            ) : (
              <Brand size="sm" />
            )}
            <p className="hidden max-w-[20rem] truncate text-[14px] text-slate-400 sm:block" dir="auto">
              {session.fileName}
              <span className="ms-2 text-slate-500">· {percent}%</span>
            </p>
          </div>

          <div className="flex items-center gap-1">
            <FriendsButton className="me-1" />
            <PointsButton className="me-1" />
            {book ? (
              <>
                <FocusTimer
                  onComplete={(seconds) => {
                    shelf.addFocusSeconds(bookId, seconds);
                    notify("أحسنت! أنهيت جلسة تركيز ٢٥ دقيقة. خذ استراحة ٥ دقائق.");
                  }}
                />
                <button
                  type="button"
                  onClick={cycleFont}
                  className={buttonStyles("ghost", "sm", "px-2.5")}
                  aria-label="تغيير حجم الخط"
                  title="حجم الخط"
                >
                  <ALargeSmall className="h-4.5 w-4.5" />
                </button>
              </>
            ) : null}
            <button type="button" onClick={handleCopy} className={buttonStyles("ghost", "sm", "px-2.5")} aria-label="نسخ الشرح" title="نسخ الشرح">
              <Copy className="h-4 w-4" />
              <span className="hidden md:inline">نسخ</span>
            </button>
            <button type="button" onClick={handleDownload} className={buttonStyles("ghost", "sm", "px-2.5")} aria-label="تنزيل الشرح" title="تنزيل الشرح">
              <Download className="h-4 w-4" />
              <span className="hidden md:inline">تنزيل</span>
            </button>
            <button
              type="button"
              onClick={() => void handleWordDownload()}
              disabled={exportingWord}
              className={buttonStyles("ghost", "sm", "px-2.5")}
              aria-label="تنزيل الملاحظات ملف Word"
              title="تنزيل الملاحظات ملف Word (.docx)"
            >
              <FileText className="h-4 w-4" />
              <span className="hidden xl:inline">{exportingWord ? "نحضّر…" : "Word"}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className={buttonStyles("ghost", "sm", "px-2.5")}
              aria-label="مشاركة ملخص الشرح"
              title="مشاركة ملخص الشرح"
            >
              <Share2 className="h-4 w-4" />
              <span className="hidden xl:inline">مشاركة</span>
            </button>
            <button type="button" onClick={() => setShowExport(true)} className={buttonStyles("ghost", "sm", "px-2.5")} aria-label="تصدير ملف مراجعة PDF" title="تصدير ملف مراجعة PDF">
              <FileDown className="h-4 w-4" />
              <span className="hidden lg:inline">ملف مراجعة</span>
            </button>
            <button type="button" onClick={handlePrint} className={buttonStyles("ghost", "sm", "px-2.5")} aria-label="طباعة أو حفظ PDF" title="طباعة أو حفظ PDF">
              <Printer className="h-4 w-4" />
              <span className="hidden md:inline">طباعة</span>
            </button>
            {book ? null : (
              <button type="button" onClick={() => setShowResetConfirm(true)} className={buttonStyles("secondary", "sm", "ms-1 px-3")}>
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">محاضرة جديدة</span>
              </button>
            )}
          </div>
        </div>

        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <div role="tablist" aria-label={book ? "أدوات الكتاب" : "أدوات المحاضرة"} className="flex gap-1 overflow-x-auto">
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  id={`tab-${item.id}`}
                  aria-selected={active}
                  aria-controls={`panel-${item.id}`}
                  onClick={() => setTab(item.id)}
                  className={cn(
                    "focus-ring relative shrink-0 px-4 pb-3 pt-2 text-[15px] font-medium transition-colors",
                    active ? "text-white" : "text-slate-500 hover:text-white",
                  )}
                >
                  <span className={active ? "hl" : undefined}>{item.label}</span>
                  {item.id === "source" ? (
                    <span className="ms-1.5 text-[12px] text-slate-500">{selectedPageCount}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-4xl px-4 pb-44 pt-6 sm:px-6">
        {!book ? <PointsTracker session={initialSession} examResult={examResult} onNotify={notify} /> : null}
        {book ? (
          <div id="panel-summary" role="tabpanel" aria-labelledby="tab-summary" className={panelClass("summary")}>
            <BookSummaryView
              book={book.file}
              store={shelf}
              onGoToPage={goToPage}
              onGoToTab={(next) => {
                setTab(next);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          </div>
        ) : null}

        <div id="panel-explanation" role="tabpanel" aria-labelledby="tab-explanation" className={panelClass("explanation")}>
          <ExplanationView
            session={session}
            printSignal={printSignal}
            pagesState={pagesState}
            heading={
              book ? (
                <>
                  <p className="text-[13.5px] text-slate-500">{book.file.meta.subject}</p>
                  <h1 className="font-display text-balance text-[1.9rem] font-bold leading-[1.5] text-white sm:text-[2.2rem]" dir="auto">
                    {title}
                  </h1>
                  <p className="mt-1 text-[14px] leading-7 text-slate-500">
                    {session.pageExplanations.length} صفحة مشروحة. علّم كل صفحة تنهيها لتتبّع تقدمك، وأضف ملاحظاتك تحتها.
                  </p>
                </>
              ) : undefined
            }
            renderPageExtras={
              book ? (item) => <BookPageTools bookId={bookId} item={item} store={shelf} onNotify={notify} /> : undefined
            }
            readPages={readPages}
            onToggleRead={
              book
                ? undefined
                : (page) => {
                    const wasRead = (shelf.state.progress[progressKey]?.read ?? []).includes(page);
                    shelf.toggleRead(progressKey, page);
                    shelf.setLastPage(progressKey, page);
                    if (!wasRead) notify(`أنهيت الصفحة ${page}`);
                  }
            }
            onAskPage={askPage}
          />
        </div>

        <div id="panel-translation" role="tabpanel" aria-labelledby="tab-translation" className={panelClass("translation")}>
          <TranslationView
            session={initialSession}
            onItemsChange={setTranslations}
            overview={book ? book.file.overview : pagesState.overview}
            printSignal={printSignal}
            onNotify={notify}
            prebuilt={hasReadyTranslations ? readyTranslations : undefined}
          />
        </div>

        {book && glossary ? (
          <div id="panel-glossary" role="tabpanel" aria-labelledby="tab-glossary" className={cn("no-print", panelClass("glossary"))}>
            <GlossaryView cards={glossary} onGoToPage={goToPage} onNotify={notify} />
          </div>
        ) : null}

        <div id="panel-cards" role="tabpanel" aria-labelledby="tab-cards" className={cn("no-print", panelClass("cards"))}>
          <FlashcardsView session={session} cards={glossary} srsScope={srsScope} onNotify={notify} />
        </div>

        <div id="panel-exam" role="tabpanel" aria-labelledby="tab-exam" className={panelClass("exam")}>
          <ExamView
            session={initialSession}
            printSignal={printSignal}
            preset={quiz && quiz.length > 0 ? quiz : undefined}
            onFinish={
              book
                ? ({ correct, total }) => shelf.recordQuiz(bookId, correct, total)
                : ({ correct, total }) =>
                    setExamResult((previous) => {
                      // نحفظ أفضل نتيجة؛ النجاح مرة واحدة يكفي لجمع النقاط (إن كانت بقية الشروط مكتملة).
                      if (!previous) return { correct, total };
                      return correct * previous.total >= previous.correct * total
                        ? { correct, total }
                        : previous;
                    })
            }
            onReviewPages={
              explainSelected
                ? (pages) => {
                    pages.forEach((page) => pagesState.refinePage(page, "simpler"));
                    setTab("explanation");
                    notify("نعيد شرح الصفحات التي أخطأت فيها بشكل أبسط");
                  }
                : undefined
            }
          />
        </div>

        {book ? (
          <div id="panel-notes" role="tabpanel" aria-labelledby="tab-notes" className={cn("no-print", panelClass("notes"))}>
            <NotesView
              bookId={bookId}
              bookTitle={book.file.meta.title}
              items={pagesState.items}
              store={shelf}
              onGoToPage={goToPage}
              onNotify={notify}
            />
          </div>
        ) : null}

        <div id="panel-source" role="tabpanel" aria-labelledby="tab-source" className={cn("no-print", panelClass("source"))}>
          <SourcePanel session={session} onNotify={notify} />
        </div>
      </main>

      {allowChat ? (
        book ? (
          <ChatBar
            session={session}
            resolveContext={resolveBookChat}
            suggestions={[...book.file.meta.suggestedQuestions.slice(0, 4), "لخّص لي هذه الصفحة التي أقرؤها"].slice(0, 6)}
            title={`اسأل عن «${book.file.meta.title}»`}
            welcome="أجيبك من صفحات هذا الكتاب وأذكر رقم الصفحة. اسأل عن فكرة غامضة أو مثال أو ما قد يأتي في الامتحان."
            footerLabel={book.file.meta.title}
            loadingLabel="أقرأ الكتاب…"
            placeholder={`اسأل عن ${book.file.meta.subject}…`}
            storageKey={`book:${bookId}`}
            askRequest={askRequest}
          />
        ) : (
          <ChatBar session={session} storageKey={lectureKey} askRequest={askRequest} />
        )
      ) : null}
      {exporting ? <BilingualSheet session={session} translations={translations} options={exportOptions} /> : null}
      <Toast message={toast?.message ?? null} tone={toast?.tone} onClose={closeToast} />

      {showExport ? (
        <div
          className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-[#111B34]/40 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setShowExport(false);
          }}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="export-dialog-title" className="sheet w-full max-w-sm p-5 shadow-lift">
            <h2 id="export-dialog-title" className="font-display text-[1.5rem] font-bold text-white">ملف مراجعة PDF</h2>
            <p className="mt-2 text-[14.5px] leading-7 text-slate-400">
              ملاحظات لكل صفحة تحفظها من نافذة الطباعة بصيغة PDF. يحمل الملف سطرًا يوضح أنه ملاحظات طالب على محاضرة بعينها.
            </p>
            <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-[14.5px] text-slate-300">
              <input type="checkbox" checked={exportOptions.original} onChange={(event) => setExportOptions((current) => ({ ...current, original: event.target.checked }))} className="h-4 w-4 accent-[#2F43D8]" />
              أضف النص الأصلي لكل صفحة
            </label>
            <label className="mt-2 flex cursor-pointer items-center gap-2.5 text-[14.5px] text-slate-300">
              <input type="checkbox" checked={exportOptions.translation} onChange={(event) => setExportOptions((current) => ({ ...current, translation: event.target.checked }))} className="h-4 w-4 accent-[#2F43D8]" />
              أضف الترجمة (من تبويب الترجمة)
            </label>
            {exportOptions.translation && translations.every((item) => item.status !== "done") ? (
              <p className="mt-2 text-[13px] leading-6 text-slate-500">لم تُترجم أي صفحة بعد، فلن تظهر الترجمة. شغّلها من تبويب «الترجمة» أولًا.</p>
            ) : null}
            <div className="mt-5 flex items-center justify-end gap-2">
              <button type="button" onClick={() => setShowExport(false)} className={buttonStyles("ghost", "sm")}>إلغاء</button>
              <button
                type="button"
                onClick={() => {
                  setShowExport(false);
                  setExporting(true);
                }}
                className={buttonStyles("primary", "sm")}
              >
                جهّز الملف
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showResetConfirm ? (
        <div
          className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-[#111B34]/40 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setShowResetConfirm(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-dialog-title"
            className="sheet w-full max-w-sm p-5 shadow-lift"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 id="reset-dialog-title" className="font-display text-[1.5rem] font-bold text-white">
                تبدأ محاضرة جديدة؟
              </h2>
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="focus-ring rounded-md p-1 text-slate-500 hover:text-white"
                aria-label="إغلاق"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-[14.5px] leading-7 text-slate-400">
              سيُحذف الشرح والترجمة والامتحان والمحادثة الحالية. انسخ الشرح أو نزّله أولًا إن أردت الاحتفاظ به.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button type="button" onClick={() => setShowResetConfirm(false)} className={buttonStyles("ghost", "sm")}>
                ابقَ هنا
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowResetConfirm(false);
                  onReset();
                }}
                className={buttonStyles("primary", "sm")}
              >
                ابدأ محاضرة جديدة
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
