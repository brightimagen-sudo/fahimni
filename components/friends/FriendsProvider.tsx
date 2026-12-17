"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type FriendPresence = "studying" | "online" | "offline";

export interface FriendItem {
  friendshipId: string;
  accountId: string;
  name: string;
  picture: string | null;
  status: FriendPresence;
  lastSeenAt: string | null;
  since: string;
}

export interface FriendsData {
  ok: true;
  me: { id: string; name: string; email: string; picture: string | null };
  friends: FriendItem[];
  incoming: FriendItem[];
  outgoing: FriendItem[];
  serverTime: string;
}

interface FriendsContextValue {
  data: FriendsData | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<FriendsData | null>;
  isOpen: boolean;
  open: () => void;
  close: () => void;
}

const FriendsContext = createContext<FriendsContextValue | null>(null);

export function useFriends(): FriendsContextValue {
  const ctx = useContext(FriendsContext);
  if (!ctx) throw new Error("useFriends must be used inside FriendsProvider");
  return ctx;
}

/**
 * يجلب حالة الأصدقاء كل 15 ثانية ويرسل نبضة حضور كل 20 ثانية أثناء ظهور الصفحة.
 * النبضة تقرأ حالة «داخل المحاضرة» من data-fahimni-studying الذي يضبطه Workspace.
 */
export function FriendsProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<FriendsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const refresh = useCallback(async (): Promise<FriendsData | null> => {
    try {
      const response = await fetch("/api/friends", { cache: "no-store" });
      const payload = (await response.json().catch(() => ({}))) as Partial<FriendsData> & { error?: string };
      if (response.ok && payload.ok) {
        setData(payload as FriendsData);
        setError(null);
        setLoading(false);
        return payload as FriendsData;
      }
      setError(payload.error ?? "تعذّر تحميل قائمة الأصدقاء.");
      setLoading(false);
      return null;
    } catch {
      setError("تعذّر الاتصال بالخادم لتحميل الأصدقاء.");
      setLoading(false);
      return null;
    }
  }, []);

  const heartbeat = useCallback(async () => {
    if (typeof document === "undefined" || document.visibilityState !== "visible") return;
    const studying = document.documentElement.getAttribute("data-fahimni-studying") === "1";
    try {
      await fetch("/api/friends", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "heartbeat", studying }),
      });
    } catch {
      /* النبضة القادمة تعيد المحاولة */
    }
  }, []);

  useEffect(() => {
    void refresh();
    const poll = window.setInterval(() => void refresh(), 15_000);
    const onFocus = () => void refresh();
    const onChanged = () => void refresh();
    window.addEventListener("focus", onFocus);
    window.addEventListener("fahimni:friends-changed", onChanged);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("fahimni:friends-changed", onChanged);
    };
  }, [refresh]);

  useEffect(() => {
    void heartbeat();
    const pulse = window.setInterval(() => void heartbeat(), 20_000);
    const onStudyState = () => void heartbeat();
    const onVisibility = () => {
      if (document.visibilityState === "visible") void heartbeat();
    };
    window.addEventListener("fahimni:study-state", onStudyState);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(pulse);
      window.removeEventListener("fahimni:study-state", onStudyState);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [heartbeat]);

  const open = useCallback(() => {
    setIsOpen(true);
    void refresh();
  }, [refresh]);
  const close = useCallback(() => setIsOpen(false), []);

  const value = useMemo<FriendsContextValue>(
    () => ({ data, loading, error, refresh, isOpen, open, close }),
    [data, loading, error, refresh, isOpen, open, close],
  );

  return <FriendsContext.Provider value={value}>{children}</FriendsContext.Provider>;
}
