"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AccessGate } from "@/components/access/AccessGate";
import { useEntitlement } from "@/components/access/EntitlementContext";
import { pointServiceLabel } from "@/lib/points";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { LandingHero } from "@/components/landing/LandingHero";
import { Library } from "@/components/landing/Library";
import { WeeklyPlan } from "@/components/landing/WeeklyPlan";
import { Footer } from "@/components/landing/Footer";
import { Materials } from "@/components/Materials";
import { Workspace, type BookReaderProps } from "@/components/workspace/Workspace";
import { ShelfSection } from "@/components/shelf/ShelfSection";
import type { OpenOptions } from "@/components/shelf/BookStage";
import { bookToSession, loadBook } from "@/lib/shelf/catalog";
import type { BookFile, CatalogBook } from "@/lib/shelf/types";
import type { ProviderStatus, StudySession } from "@/lib/types";

interface OpenBook {
  file: BookFile;
  tab?: OpenOptions["tab"];
  page?: number;
}

function HomeContent() {
  const entitlement = useEntitlement();
  const limited = entitlement.mode === "services";
  const [session, setSession] = useState<StudySession | null>(null);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);
  const [checkingProvider, setCheckingProvider] = useState(true);
  const [reading, setReading] = useState<OpenBook | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const loadStatus = async () => {
      try {
        const response = await fetch("/api/explain", {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("status request failed");
        const data = (await response.json()) as ProviderStatus;
        if (!controller.signal.aborted) setProviderStatus(data);
      } catch {
        if (!controller.signal.aborted) setProviderStatus(null);
      } finally {
        if (!controller.signal.aborted) setCheckingProvider(false);
      }
    };

    void loadStatus();
    return () => controller.abort();
  }, []);

  const handleComplete = useCallback((nextSession: StudySession) => {
    setSession(nextSession);
    window.scrollTo(0, 0);
  }, []);

  const openBook = useCallback(async (book: CatalogBook, options?: OpenOptions) => {
    setOpenError(null);
    try {
      const file = await loadBook(book.file);
      setReading({ file, tab: options?.tab, page: options?.page });
      window.scrollTo(0, 0);
    } catch {
      setOpenError("تعذّر فتح الكتاب. تحقق من الاتصال وأعد المحاولة.");
    }
  }, []);

  const closeBook = useCallback(() => {
    setReading(null);
    window.setTimeout(() => document.getElementById("shelf")?.scrollIntoView({ block: "start" }), 80);
  }, []);

  const readingSession = useMemo(() => (reading ? bookToSession(reading.file) : null), [reading]);
  const readerProps: BookReaderProps | undefined = reading
    ? { file: reading.file, initialTab: reading.tab, initialPage: reading.page, onBack: closeBook }
    : undefined;

  const handleReset = useCallback(() => {
    setSession(null);
    window.scrollTo(0, 0);
  }, []);

  return (
    <>
      <AnimatePresence mode="wait" initial={false}>
        {readingSession && readerProps ? (
          <motion.div
            key={`book-${readerProps.file.meta.id}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <Workspace session={readingSession} onReset={closeBook} book={readerProps} />
          </motion.div>
        ) : session ? (
          <motion.div
            key="workspace"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <Workspace session={session} onReset={handleReset} />
          </motion.div>
        ) : (
          <motion.div
            key="landing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="relative z-10 pb-16 md:pb-0"
          >
            <SiteHeader />
            {limited ? (
              <div className="mx-auto max-w-3xl px-4 pt-4 sm:px-6">
                <p className="rounded-xl border border-brand/30 bg-brand/[0.06] px-4 py-3 text-[13.5px] leading-7 text-slate-300">
                  <span className="font-semibold text-brand-soft">باقتك المجانية فعّالة:</span>{" "}
                  {entitlement.services.map(pointServiceLabel).join(" + ")}
                  {" "}· 7 أيام من استبدال نقاطك. الخدمات الثانية ترجعها لما تشترك أو تستبدل باقة جديدة.
                </p>
              </div>
            ) : null}
            <main>
              <LandingHero
                providerStatus={providerStatus}
                checkingProvider={checkingProvider}
                onComplete={handleComplete}
              />
              {limited ? null : (
                <>
                  <Materials />
                  <ShelfSection onOpenBook={openBook} />
                  {openError ? (
                    <p role="alert" className="mx-auto max-w-6xl px-4 pb-6 text-[14.5px] text-pen-dark sm:px-6">
                      {openError}
                    </p>
                  ) : null}
                  <Library onOpen={handleComplete} />
                  <WeeklyPlan
                    onOpenLecture={handleComplete}
                    onOpenBook={(book, options) => void openBook(book, options)}
                  />
                </>
              )}
            </main>
            <Footer />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export default function HomePage() {
  return (
    <AccessGate>
      <HomeContent />
    </AccessGate>
  );
}
