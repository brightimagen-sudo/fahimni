"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  CheckCircle2,
  FileSearch,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { StudyModePicker } from "@/components/upload/StudyModePicker";
import { PageRangePicker } from "@/components/upload/PageRangePicker";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { GENERATION_STEPS, getStudyMode } from "@/lib/modes";
import { ApiKeyPanel } from "@/components/upload/ApiKeyPanel";

/** الطلاب يدخلون بمفتاح الاشتراك فقط؛ مفتاح الذكاء الاصطناعي يبقى عند صاحب الموقع. */
const SHOW_OWN_KEY_PANEL = false; // اللوحة صارت في أعلى الصفحة (ApiKeyPanel في page.tsx)
import { loadUserAi } from "@/lib/userKey";
import { PdfExtractionError } from "@/lib/pdf";
import { ACCEPT_ATTR, extractAnyFile, fileKind } from "@/lib/extract";
import { buildDocumentText, detectLanguage, meaningfulLength } from "@/lib/text";
import { createInitialPageExplanations } from "@/lib/pages";
import type {
  ExtractedPage,
  ProviderStatus,
  StudyMode,
  StudySession,
} from "@/lib/types";
import { buttonStyles } from "@/lib/ui";
import { cn, formatFileSize } from "@/lib/utils";

type Phase = "idle" | "extracting" | "ready" | "generating";
type RangeMode = "all" | "custom";

interface UploaderProps {
  providerStatus: ProviderStatus | null;
  checkingProvider: boolean;
  onComplete: (session: StudySession) => void;
}

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const CLIENT_DOCUMENT_LIMIT = 300_000;

function isSupportedFile(file: File): boolean {
  return fileKind(file) !== null;
}

function errorMessage(error: unknown): string {
  if (error instanceof PdfExtractionError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return "حدث خطأ غير متوقع. أعد المحاولة.";
}

export function Uploader({
  providerStatus,
  checkingProvider,
  onComplete,
}: UploaderProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<ExtractedPage[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [rangeMode, setRangeMode] = useState<RangeMode>("all");
  const [from, setFrom] = useState("1");
  const [to, setTo] = useState("1");
  const [mode, setMode] = useState<StudyMode>("simple");
  const [genStep, setGenStep] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const dragCounter = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const [hasUserKey, setHasUserKey] = useState(false);
  useEffect(() => {
    const sync = () => setHasUserKey(Boolean(loadUserAi().apiKey));
    sync();
    window.addEventListener("fahimni:key-changed", sync);
    return () => window.removeEventListener("fahimni:key-changed", sync);
  }, []);
  const apiConfigured = (providerStatus ? providerStatus.configured : true) || hasUserKey;
  const providerLabel =
    providerStatus?.provider === "gemini" ? "Gemini" : "OpenAI-compatible";

  const parsedFrom = Number.parseInt(from, 10);
  const parsedTo = Number.parseInt(to, 10);
  const customValid =
    Number.isInteger(parsedFrom) &&
    Number.isInteger(parsedTo) &&
    parsedFrom >= 1 &&
    parsedTo <= pageCount &&
    parsedFrom <= parsedTo;
  const rangeInvalid = rangeMode === "custom" && !customValid;

  const selectedFrom = rangeMode === "all" ? 1 : customValid ? parsedFrom : 1;
  const selectedTo = rangeMode === "all" ? pageCount : customValid ? parsedTo : pageCount;
  const selectedCount =
    rangeMode === "all" ? pageCount : customValid ? parsedTo - parsedFrom + 1 : 0;

  const selectedPages = useMemo(
    () =>
      pages.filter(
        (page) =>
          page.pageNumber >= selectedFrom && page.pageNumber <= selectedTo,
      ),
    [pages, selectedFrom, selectedTo],
  );

  useEffect(() => {
    if (phase !== "generating") return;
    setGenStep(0);
    const timer = window.setInterval(() => {
      setGenStep((step) => Math.min(step + 1, GENERATION_STEPS.length - 1));
    }, 2800);
    return () => window.clearInterval(timer);
  }, [phase]);

  const reset = () => {
    abortRef.current?.abort();
    setPhase("idle");
    setFile(null);
    setPages([]);
    setPageCount(0);
    setWarning(null);
    setError(null);
    setProgress(0);
    setProgressLabel("");
    setRangeMode("all");
    setFrom("1");
    setTo("1");
    setMode("simple");
    setDragActive(false);
    dragCounter.current = 0;
    if (inputRef.current) inputRef.current.value = "";
  };

  const startExtraction = async (selectedFile: File) => {
    setError(null);
    setWarning(null);

    if (!isSupportedFile(selectedFile)) {
      setFile(null);
      setPhase("idle");
      setError("صيغة الملف غير مدعومة. ارفع PDF أو صورة أو Word (docx) أو PowerPoint (pptx) أو ملف نصي.");
      return;
    }

    if (selectedFile.size === 0) {
      setFile(null);
      setPhase("idle");
      setError("الملف فارغ. اختر ملفًا يحتوي على محتوى.");
      return;
    }

    if (selectedFile.size > MAX_FILE_BYTES) {
      setFile(null);
      setPhase("idle");
      setError("حجم الملف أكبر من ٥٠ ميجابايت. قسّم المحاضرة إلى ملفات أصغر ثم ارفعها.");
      return;
    }

    setFile(selectedFile);
    setPages([]);
    setPageCount(0);
    setPhase("extracting");
    setProgress(2);
    setProgressLabel("نفتح الملف ونقرأ بنيته…");

    try {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const result = await extractAnyFile(
        selectedFile,
        (update) => {
          setProgress(update.percent);
          setProgressLabel(update.label);
        },
        controller.signal,
      );

      setPages(result.pages);
      setPageCount(result.pageCount);
      setFrom("1");
      setTo(String(result.pageCount));
      setRangeMode("all");
      setWarning(result.warning ?? null);
      setProgress(100);
      setProgressLabel("تم استخراج المحاضرة بنجاح");
      setPhase("ready");
    } catch (extractionError) {
      if (extractionError instanceof DOMException && extractionError.name === "AbortError") return;
      setFile(null);
      setPages([]);
      setPageCount(0);
      setPhase("idle");
      setError(errorMessage(extractionError));
    }
  };

  // يفتح ملفًا من مكتبة المواد داخل المساعد (حدث من Materials)
  const startRef = useRef(startExtraction);
  startRef.current = startExtraction;
  useEffect(() => {
    const onOpen = (event: Event) => {
      const opened = (event as CustomEvent<{ file?: File }>).detail?.file;
      if (!opened) return;
      void startRef.current(opened);
      document.getElementById("uploader")?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    window.addEventListener("fahimni:open-file", onOpen);
    return () => window.removeEventListener("fahimni:open-file", onOpen);
  }, []);

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    event.target.value = "";
    if (selectedFile) void startExtraction(selectedFile);
  };

  const openFilePicker = () => {
    if (phase === "extracting" || phase === "generating") return;
    inputRef.current?.click();
  };

  const onDropzoneKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openFilePicker();
    }
  };

  const hasDraggedFiles = (event: DragEvent<HTMLDivElement>) =>
    Array.from(event.dataTransfer.types).includes("Files");

  const handleDragEnter = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!hasDraggedFiles(event)) return;
    dragCounter.current += 1;
    setDragActive(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!hasDraggedFiles(event)) return;
    event.dataTransfer.dropEffect = "copy";
    setDragActive(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragCounter.current = Math.max(0, dragCounter.current - 1);
    if (dragCounter.current === 0) setDragActive(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    dragCounter.current = 0;
    setDragActive(false);
    const droppedFile = event.dataTransfer.files?.[0];
    if (droppedFile) void startExtraction(droppedFile);
    else setError("لم نعثر على ملف في السحب. جرّب اختيار الملف يدويًا.");
  };

  const handleGenerate = async () => {
    if (!file || pages.length === 0) {
      setError("ارفع محاضرة PDF أولًا ثم حاول مجددًا.");
      return;
    }

    if (rangeInvalid) {
      setError(
        `نطاق الصفحات غير صحيح. اختر رقمًا بين ١ و${pageCount}، وتأكد أن بداية النطاق أقل من نهايته.`,
      );
      return;
    }

    if (providerStatus && !providerStatus.configured && !loadUserAi().apiKey) {
      setError("أدخل مفتاح Gemini في أعلى الصفحة أولًا، ثم اضغط «ابدأ» من جديد.");
      window.dispatchEvent(new Event("fahimni:need-key"));
      return;
    }

    const rawDocumentText = buildDocumentText(selectedPages);
    if (meaningfulLength(rawDocumentText) < 40) {
      setError(
        "الصفحات المختارة لا تحتوي على نص كافٍ. اختر نطاقًا آخر يحتوي محتوى نصيًا، أو استخدم نسخة PDF غير ممسوحة ضوئيًا.",
      );
      return;
    }

    const effectiveFrom = rangeMode === "all" ? 1 : parsedFrom;
    const effectiveTo = rangeMode === "all" ? pageCount : parsedTo;
    const language = detectLanguage(rawDocumentText.slice(0, CLIENT_DOCUMENT_LIMIT));

    setError(null);

    // The workspace opens immediately with one card per selected page and fills them in as
    // each page is explained, so the page count of the explanation always matches the PDF.
    onComplete({
      fileName: file.name,
      fileSize: file.size,
      pageCount,
      pages,
      selectedFrom: effectiveFrom,
      selectedTo: effectiveTo,
      mode,
      language,
      explanation: "",
      generatedAt: new Date().toISOString(),
      truncated: false,
      pageExplanations: createInitialPageExplanations(pages, effectiveFrom, effectiveTo),
    });
  };

  const readyMode = getStudyMode(mode);
  const canGenerate = apiConfigured;

  return (
    <section
      id="uploader"
      className="surface-card relative overflow-hidden scroll-mt-28"
      aria-labelledby="uploader-title"
    >
      <div className="relative px-4 pt-4 sm:px-6 sm:pt-6">
        {SHOW_OWN_KEY_PANEL ? (
          <ApiKeyPanel
            serverConfigured={Boolean(providerStatus?.configured)}
            onKeyChange={setHasUserKey}
          />
        ) : null}
      </div>
      <div
        aria-hidden="true"
        className="absolute inset-x-12 top-0 h-px bg-gradient-to-l from-transparent via-brand/60 to-transparent"
      />
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-medium tracking-wide text-brand-soft">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand" />
              </span>
              مساحة المذاكرة الذكية
            </div>
            <h2
              id="uploader-title"
              className="mt-2 text-[1.3rem] font-semibold leading-snug tracking-tight text-white"
            >
              ارفع محاضرة وابدأ الفهم
            </h2>
            <p className="mt-1 text-xs leading-6 text-slate-500">
              ملف PDF نصي، بأي لغة — نستخرج النص داخل متصفحك.
            </p>
          </div>

          <span className="hidden h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.025] px-2.5 text-[10px] text-slate-500 sm:flex">
            <FileText className="h-3.5 w-3.5" />
            PDF
          </span>
        </div>

        <AnimatePresence initial={false}>
          {error ? (
            <motion.div
              key="error"
              initial={{ opacity: 0, height: 0, marginTop: 0 }}
              animate={{ opacity: 1, height: "auto", marginTop: 16 }}
              exit={{ opacity: 0, height: 0, marginTop: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <InlineAlert tone="error" title="تعذّر إكمال العملية">
                {error}
              </InlineAlert>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div className="mt-5">
          <AnimatePresence mode="wait" initial={false}>
            {phase === "idle" ? (
              <motion.div
                key="idle"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept={ACCEPT_ATTR}
                  className="sr-only"
                  onChange={handleInputChange}
                  tabIndex={-1}
                  aria-hidden="true"
                />
                <div
                  role="button"
                  tabIndex={0}
                  onClick={openFilePicker}
                  onKeyDown={onDropzoneKeyDown}
                  onDragEnter={handleDragEnter}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  aria-label="رفع محاضرة: اسحب الملف هنا أو اضغط للاختيار"
                  className={cn(
                    "focus-ring group relative flex min-h-[252px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed p-6 text-center transition-all duration-300",
                    dragActive
                      ? "border-brand bg-brand/[0.07] shadow-glow"
                      : "border-white/[0.14] bg-ink-950/30 hover:border-brand/40 hover:bg-brand/[0.03]",
                  )}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                    style={{
                      background:
                        "radial-gradient(ellipse at 50% 10%, rgba(16,185,129,0.08), transparent 62%)",
                    }}
                  />

                  <motion.div
                    animate={{ scale: dragActive ? 1.08 : 1, y: dragActive ? -3 : 0 }}
                    transition={{ type: "spring", stiffness: 280, damping: 20 }}
                    className="relative"
                  >
                    <div className="absolute inset-0 rounded-2xl bg-brand/25 blur-2xl" />
                    <div className="relative grid h-16 w-16 place-items-center rounded-2xl border border-brand/20 bg-gradient-to-br from-brand/15 to-ink-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
                      <UploadCloud className="h-7 w-7 text-brand-soft" strokeWidth={1.6} />
                      <Sparkles className="absolute -left-1.5 -top-1.5 h-4 w-4 text-gold" />
                    </div>
                  </motion.div>

                  <p className="mt-5 text-[15px] font-semibold text-white">
                    {dragActive ? "أفلت الملف هنا" : "اسحب محاضرتك هنا"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    أو{" "}
                    <span className="font-medium text-brand-soft underline decoration-brand/30 underline-offset-4">
                      اختر ملفًا من جهازك
                    </span>
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5">
                    {["PDF · صور · Word · PowerPoint", "الممسوح ضوئيًا (OCR)", "حتى 50 MB"].map((chip) => (
                      <span
                        key={chip}
                        className="inline-flex h-6 items-center rounded-md border border-white/[0.07] bg-white/[0.025] px-2 text-[10px] text-slate-500"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>

                  <p className="mt-4 max-w-[19rem] text-[10px] leading-5 text-slate-600">
                    الملفات الممسوحة ضوئيًا والصور تُقرأ بالتعرف الضوئي (OCR)، وقد يستغرق ذلك وقتًا أطول.
                  </p>
                </div>
              </motion.div>
            ) : null}

            {phase === "extracting" ? (
              <motion.div
                key="extracting"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="rounded-2xl border border-white/[0.07] bg-ink-950/35 p-5"
              >
                <div className="flex items-center gap-3">
                  <div className="relative grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-brand/20 bg-brand/[0.07]">
                    <FileText className="h-5 w-5 text-brand-soft" />
                    <motion.span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl border border-brand/40"
                      animate={{ opacity: [0.25, 0.8, 0.25], scale: [1, 1.08, 1] }}
                      transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-slate-200" dir="auto">
                      {file?.name}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      {file ? formatFileSize(file.size) : ""} • جارٍ استخراج النص
                    </p>
                  </div>
                  <span className="font-mono text-sm tabular-nums text-brand-soft">
                    {Math.round(progress)}%
                  </span>
                </div>

                <div
                  className="mt-4 h-2 overflow-hidden rounded-full bg-white/[0.055]"
                  role="progressbar"
                  aria-valuenow={Math.round(progress)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="نسبة استخراج النص"
                >
                  <motion.div
                    className="relative h-full overflow-hidden rounded-full bg-gradient-to-l from-emerald-400 via-brand to-teal-500"
                    animate={{ width: `${Math.max(2, progress)}%` }}
                    transition={{ duration: 0.35, ease: "easeOut" }}
                  >
                    <span className="progress-sheen absolute inset-y-0 w-1/3 bg-gradient-to-l from-transparent via-white/25 to-transparent" />
                  </motion.div>
                </div>

                <div className="mt-3 flex items-start justify-between gap-3">
                  <p className="text-[10px] leading-5 text-slate-500" aria-live="polite">
                    {progressLabel || "نقرأ صفحات المحاضرة…"}
                  </p>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[9px] text-slate-600">
                    <ShieldCheck className="h-3 w-3" />
                    محليًا
                  </span>
                </div>

                <p className="mt-4 flex items-start gap-1.5 rounded-lg border border-white/[0.05] bg-white/[0.02] p-2.5 text-[10px] leading-5 text-slate-500">
                  <FileSearch className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                  نقرأ الصفحات صفحةً بصفحة داخل متصفحك. لا يتم رفع ملف PDF نفسه إلى
                  أي خادم.
                </p>
              </motion.div>
            ) : null}

            {phase === "ready" ? (
              <motion.div
                key="ready"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div className="flex items-center gap-3 rounded-xl border border-brand/15 bg-brand/[0.045] p-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-brand/20 bg-brand/10">
                    <FileText className="h-4 w-4 text-brand-soft" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-slate-100" dir="auto">
                      {file?.name}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-slate-500">
                      <span>{file ? formatFileSize(file.size) : ""}</span>
                      <span className="text-slate-700">•</span>
                      <span>{pageCount} صفحة</span>
                      <span className="text-slate-700">•</span>
                      <span className="inline-flex items-center gap-1 text-brand-soft">
                        <CheckCircle2 className="h-3 w-3" />
                        تم استخراج النص
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={openFilePicker}
                      className="focus-ring rounded-lg p-2 text-slate-500 transition hover:bg-white/[0.05] hover:text-slate-200"
                      aria-label="تغيير الملف"
                      title="تغيير الملف"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={reset}
                      className="focus-ring rounded-lg p-2 text-slate-500 transition hover:bg-rose-400/10 hover:text-rose-300"
                      aria-label="إزالة الملف"
                      title="إزالة الملف"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {warning ? (
                  <InlineAlert tone="warning" title="ملاحظة عن بعض الصفحات">
                    {warning}
                  </InlineAlert>
                ) : null}

                <PageRangePicker
                  pageCount={pageCount}
                  rangeMode={rangeMode}
                  from={from}
                  to={to}
                  selectedCount={selectedCount}
                  invalid={rangeInvalid}
                  onRangeModeChange={setRangeMode}
                  onFromChange={(value) => setFrom(value.replace(/[^\d]/g, "").slice(0, 4))}
                  onToChange={(value) => setTo(value.replace(/[^\d]/g, "").slice(0, 4))}
                />

                <StudyModePicker value={mode} onChange={setMode} />

                <div className="pt-0.5">
                  <button
                    type="button"
                    onClick={handleGenerate}
                    disabled={!canGenerate}
                    title={
                      canGenerate
                        ? undefined
                        : "أدخل مفتاح API الخاص بك أولًا"
                    }
                    className={buttonStyles("primary", "lg", "group w-full")}
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>ولّد الشرح الآن</span>
                    <ArrowLeft className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
                  </button>
                  <p className="mt-2.5 text-center text-[10px] leading-5 text-slate-600">
                    {readyMode.shortLabel} • سيُشرح{" "}
                    <span className="text-slate-400">{selectedCount || 0} صفحة</span> من{" "}
                    {pageCount} • شرح كل صفحة في بطاقة مستقلة
                  </p>
                </div>
              </motion.div>
            ) : null}

            {phase === "generating" ? (
              <motion.div
                key="generating"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
                className="flex flex-col items-center rounded-2xl border border-white/[0.07] bg-ink-950/35 px-5 py-7 text-center"
              >
                <div className="relative grid h-16 w-16 place-items-center">
                  <motion.span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border border-dashed border-brand/40"
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 9, ease: "linear" }}
                  />
                  <div className="absolute inset-2 rounded-full bg-brand/10 blur-md" />
                  <span className="absolute inset-3 rounded-full border border-brand/15" />
                  <Sparkles className="relative h-6 w-6 text-brand-soft" />
                  <motion.span
                    aria-hidden="true"
                    className="absolute -right-0.5 top-1 h-1.5 w-1.5 rounded-full bg-gold"
                    animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.2, 0.8] }}
                    transition={{ repeat: Infinity, duration: 2 }}
                  />
                </div>

                <h3 className="mt-5 text-base font-semibold text-white">
                  نجهّز شرحك الآن…
                </h3>
                <p className="mt-1 max-w-xs truncate text-[10px] text-slate-500" dir="auto">
                  {file?.name}
                </p>

                <div className="mt-6 w-full max-w-sm space-y-1.5 text-start">
                  {GENERATION_STEPS.map((step, index) => {
                    const done = index < genStep;
                    const active = index === genStep;

                    return (
                      <div
                        key={step}
                        className={cn(
                          "flex items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors",
                          active && "bg-white/[0.03]",
                        )}
                      >
                        <span className="grid h-5 w-5 shrink-0 place-items-center">
                          {done ? (
                            <CheckCircle2 className="h-4 w-4 text-brand" />
                          ) : active ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-soft" />
                          ) : (
                            <span className="h-3 w-3 rounded-full border border-white/15" />
                          )}
                        </span>
                        <span
                          className={cn(
                            "text-[11px] leading-5 transition-colors",
                            done
                              ? "text-slate-500"
                              : active
                                ? "text-slate-200"
                                : "text-slate-600",
                          )}
                        >
                          {step}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-5 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-white/[0.05]">
                  <motion.div
                    className="h-full w-1/3 rounded-full bg-gradient-to-l from-brand to-teal-400"
                    animate={{ x: ["-120%", "420%"] }}
                    transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
                  />
                </div>

                <p className="mt-4 flex items-center gap-1.5 text-[10px] text-slate-600">
                  <Sparkles className="h-3 w-3 text-gold/70" />
                  قد يستغرق من ١٥ إلى ٤٠ ثانية حسب طول المحاضرة.
                </p>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>


        <div className="mt-4 border-t border-white/[0.05] pt-3">
          {checkingProvider ? (
            <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-600">
              <Loader2 className="h-3 w-3 animate-spin" />
              نتحقق من إعدادات مزوّد الذكاء الاصطناعي…
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-500" />
                النص يُستخرج داخل متصفحك — لا نخزّن ملفاتك.
              </span>
              {providerStatus ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand/80" />
                  {providerLabel}
                  <span
                    className="max-w-[11rem] truncate font-mono text-[9px] text-slate-600"
                    dir="ltr"
                  >
                    {providerStatus.model}
                  </span>
                </span>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
