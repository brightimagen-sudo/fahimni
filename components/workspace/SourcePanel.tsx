"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  FileSearch,
  FileText,
  Info,
  ScanLine,
  ShieldCheck,
} from "lucide-react";
import { copyToClipboard, formatPageRange, cn } from "@/lib/utils";
import { buildDocumentText } from "@/lib/text";
import { buttonStyles } from "@/lib/ui";
import type { StudySession } from "@/lib/types";
import type { ToastTone } from "@/components/ui/Toast";

interface SourcePanelProps {
  session: StudySession;
  onNotify: (message: string, tone?: ToastTone) => void;
}

export function SourcePanel({ session, onNotify }: SourcePanelProps) {
  const selectedPages = useMemo(
    () =>
      session.pages.filter(
        (page) =>
          page.pageNumber >= session.selectedFrom &&
          page.pageNumber <= session.selectedTo,
      ),
    [session],
  );

  const [currentPage, setCurrentPage] = useState(session.selectedFrom);
  const [copying, setCopying] = useState(false);

  const currentIndex = selectedPages.findIndex(
    (page) => page.pageNumber === currentPage,
  );
  const page = currentIndex >= 0 ? selectedPages[currentIndex] : selectedPages[0];
  const safeIndex = currentIndex >= 0 ? currentIndex : 0;
  const canGoPrevious = safeIndex > 0;
  const canGoNext = safeIndex < selectedPages.length - 1;

  const goTo = (index: number) => {
    const next = selectedPages[index];
    if (next) setCurrentPage(next.pageNumber);
  };

  const copyPage = async () => {
    if (!page) return;
    setCopying(true);
    const ok = await copyToClipboard(`--- صفحة ${page.pageNumber} ---\n${page.text}`);
    setCopying(false);
    onNotify(
      ok ? "تم نسخ نص الصفحة" : "تعذّر النسخ من المتصفح. جرّب تحديد النص يدويًا.",
      ok ? "success" : "error",
    );
  };

  const copyAll = async () => {
    setCopying(true);
    const ok = await copyToClipboard(buildDocumentText(selectedPages));
    setCopying(false);
    onNotify(
      ok ? "تم نسخ النص الكامل للصفحات المحددة" : "تعذّر النسخ من المتصفح.",
      ok ? "success" : "error",
    );
  };

  const totalCharacters = selectedPages.reduce(
    (sum, item) => sum + item.text.length,
    0,
  );

  return (
    <div className="space-y-4">
      <div className="surface-card flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-sky-400/20 bg-sky-400/[0.07]">
            <FileSearch className="h-[18px] w-[18px] text-sky-300" />
          </span>
          <div>
            <h2 className="text-[15px] font-semibold text-white">النص الأصلي للمحاضرة</h2>
            <p className="mt-1 text-[10.5px] leading-6 text-slate-500">
              {formatPageRange(session.selectedFrom, session.selectedTo)} من أصل{" "}
              {session.pageCount} • تم استخراجه محليًا من PDF عبر pdf.js
            </p>
            <p className="mt-1 flex items-center gap-1 text-[9.5px] text-slate-600">
              <Info className="h-3 w-3" />
              النص آلي، وقد تظهر أخطاء في ترتيب الأسطر أو الرموز.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copyAll}
            disabled={copying}
            className={buttonStyles("secondary", "sm")}
          >
            <Copy className="h-3.5 w-3.5" />
            نسخ النص كاملًا
          </button>
          <span className="inline-flex items-center gap-1 rounded-md border border-brand/15 bg-brand/[0.05] px-2 py-1 text-[9px] text-brand-soft">
            <ShieldCheck className="h-3 w-3" />
            محلي
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-ink-800/45">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.055] px-4 py-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => goTo(safeIndex - 1)}
              disabled={!canGoPrevious}
              className="focus-ring grid h-8 w-8 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.025] text-slate-400 transition hover:bg-white/[0.05] hover:text-white disabled:pointer-events-none disabled:opacity-30"
              aria-label="الصفحة السابقة"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <label className="relative">
              <span className="sr-only">اختر الصفحة</span>
              <select
                value={page?.pageNumber ?? session.selectedFrom}
                onChange={(event) => setCurrentPage(Number(event.target.value))}
                className="focus-ring h-8 min-w-[7.5rem] appearance-none rounded-lg border border-white/[0.08] bg-ink-950/60 px-3 pe-7 text-[10.5px] text-slate-300"
              >
                {selectedPages.map((item, index) => (
                  <option key={item.pageNumber} value={item.pageNumber}>
                    صفحة {item.pageNumber} ({index + 1} من {selectedPages.length})
                  </option>
                ))}
              </select>
              <ChevronDownMini />
            </label>

            <button
              type="button"
              onClick={() => goTo(safeIndex + 1)}
              disabled={!canGoNext}
              className="focus-ring grid h-8 w-8 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.025] text-slate-400 transition hover:bg-white/[0.05] hover:text-white disabled:pointer-events-none disabled:opacity-30"
              aria-label="الصفحة التالية"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-3 text-[9.5px] text-slate-600">
            <span className="inline-flex items-center gap-1">
              <FileText className="h-3 w-3" />
              {page ? `${page.text.length.toLocaleString("en-US")} حرفًا` : "—"}
            </span>
            <span className="h-3 w-px bg-white/[0.08]" />
            <span>{totalCharacters.toLocaleString("en-US")} حرفًا إجمالًا</span>
            <button
              type="button"
              onClick={copyPage}
              disabled={!page || copying}
              className="focus-ring ms-1 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-slate-500 transition hover:bg-white/[0.04] hover:text-slate-300 disabled:opacity-40"
            >
              <Copy className="h-3 w-3" />
              نسخ الصفحة
            </button>
          </div>
        </div>

        <div className="nice-scroll max-h-[62vh] min-h-[380px] overflow-y-auto p-5 sm:p-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={page?.pageNumber ?? "empty"}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
            >
              <div className="mb-3 flex items-center gap-2 border-b border-white/[0.05] pb-2.5">
                <span className="font-mono text-[9px] uppercase tracking-widest text-slate-600">
                  Page {page?.pageNumber ?? "—"}
                </span>
                <span className="h-2.5 w-px bg-white/10" />
                <span className="text-[9px] text-slate-600">
                  {page?.text.trim()
                    ? `${page.text.trim().split(/\s+/).length} كلمة تقريبًا`
                    : "صفحة بدون نص"}
                </span>
              </div>

              {page?.text.trim() ? (
                <p className="source-text" dir="auto">
                  {page.text}
                </p>
              ) : (
                <div className="flex min-h-[240px] flex-col items-center justify-center text-center">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.02]">
                    <ScanLine className="h-5 w-5 text-slate-600" />
                  </span>
                  <p className="mt-3 text-xs text-slate-500">
                    لا يحتوي هذا الجزء على نص قابل للاستخراج.
                  </p>
                  <p className="mt-1 text-[10px] text-slate-600">
                    قد تكون الصفحة صورة أو رسمًا.
                  </p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function ChevronDownMini() {
  return (
    <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-slate-600">
      <svg viewBox="0 0 20 20" fill="none" className="h-3 w-3" aria-hidden="true">
        <path
          d="m5 7.5 5 5 5-5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
