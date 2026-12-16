"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { PointsSummary } from "@/lib/points";
import { accessHeaders, loadAccessCode } from "@/lib/userKey";

interface PointsContextValue {
  summary: PointsSummary | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<PointsSummary | null>;
  isOpen: boolean;
  open: () => void;
  close: () => void;
}

const PointsContext = createContext<PointsContextValue | null>(null);

export function usePoints(): PointsContextValue {
  const ctx = useContext(PointsContext);
  if (!ctx) throw new Error("usePoints must be used inside PointsProvider");
  return ctx;
}

/** يجلب ويخزّن ملخص «نقاط فَهِّمني» للطالب الحالي ويعيد تحميله بعد أي كسب أو استبدال. */
export function PointsProvider({ children }: { children: ReactNode }) {
  const [summary, setSummary] = useState<PointsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const refresh = useCallback(async (): Promise<PointsSummary | null> => {
    if (!loadAccessCode()) {
      setSummary(null);
      setLoading(false);
      setError("سجّل الدخول أولًا لتشوف نقاطك.");
      return null;
    }
    try {
      const response = await fetch("/api/points/summary", {
        cache: "no-store",
        headers: accessHeaders(),
      });
      const data = (await response.json().catch(() => ({}))) as Partial<PointsSummary> & { error?: string };
      if (response.ok && data.ok) {
        const next = data as PointsSummary;
        setSummary(next);
        setError(null);
        setLoading(false);
        return next;
      }
      setError(data.error ?? "تعذّر تحميل نقاطك الآن.");
      setLoading(false);
      return null;
    } catch {
      setError("تعذّر الاتصال بالخادم. تحقق من الإنترنت وأعد المحاولة.");
      setLoading(false);
      return null;
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onChange = () => void refresh();
    // عند تغيّر الصلاحية (شهر مجاني/باقة خدمات) نغلق المحفظة ونحدّث الملخص بعد إعادة الفحص.
    const onAccessChanged = () => {
      setIsOpen(false);
      void refresh();
    };
    window.addEventListener("fahimni:points-changed", onChange);
    window.addEventListener("focus", onChange);
    window.addEventListener("fahimni:access-changed", onAccessChanged);
    return () => {
      window.removeEventListener("fahimni:points-changed", onChange);
      window.removeEventListener("focus", onChange);
      window.removeEventListener("fahimni:access-changed", onAccessChanged);
    };
  }, [refresh]);

  const open = useCallback(() => {
    setIsOpen(true);
    void refresh();
  }, [refresh]);
  const close = useCallback(() => setIsOpen(false), []);

  const value = useMemo<PointsContextValue>(
    () => ({ summary, loading, error, refresh, isOpen, open, close }),
    [summary, loading, error, refresh, isOpen, open, close],
  );

  return <PointsContext.Provider value={value}>{children}</PointsContext.Provider>;
}
