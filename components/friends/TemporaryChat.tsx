"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Loader2, Send } from "lucide-react";
import { FriendAvatar } from "./FriendAvatar";
import type { FriendItem } from "./FriendsProvider";
import { buttonStyles, inputStyles } from "@/lib/ui";
import { cn } from "@/lib/utils";

interface ChatConfig {
  channel: string;
  url: string;
  key: string;
  friend: { id: string; name: string; picture: string | null };
  me: { id: string; name: string; picture: string | null };
}

interface ChatMessage {
  id: string;
  mine: boolean;
  text: string;
  at: number;
}

const MESSAGE_TTL_MS = 10 * 60 * 1000;
const MAX_MESSAGES = 50;

/**
 * شات مؤقت 100%: الرسائل تمرّ عبر Supabase Realtime Broadcast فقط (ما تُخزن في قاعدة بيانات
 * ولا localStorage ولا IndexedDB). تُحذف من الذاكرة عند إغلاق المحادثة أو بعد 10 دقائق.
 */
export function TemporaryChat({ friend, onBack }: { friend: FriendItem; onBack: () => void }) {
  const [config, setConfig] = useState<ChatConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<"connecting" | "connected" | "error">("connecting");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const configRef = useRef<ChatConfig | null>(null);
  const clientRef = useRef<any>(null);
  const channelRef = useRef<any>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setStatus("connecting");
    setMessages([]);
    setNotice(null);

    const connect = async () => {
      try {
        const response = await fetch(`/api/friends/chat?id=${encodeURIComponent(friend.friendshipId)}`, { cache: "no-store" });
        const cfg = (await response.json().catch(() => ({}))) as ChatConfig & { ok?: boolean; error?: string };
        if (cancelled) return;
        if (!response.ok || !cfg.ok) {
          setError(cfg.error ?? "تعذّر فتح الشات المؤقت.");
          setLoading(false);
          return;
        }
        setConfig(cfg);
        configRef.current = cfg;
        const mod = await import("@supabase/supabase-js");
        if (cancelled) return;
        const client = mod.createClient(cfg.url, cfg.key, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        });
        clientRef.current = client;
        const channel = client.channel(cfg.channel, { config: { broadcast: { ack: true, self: false } } });
        channelRef.current = channel;
        channel.on("broadcast", { event: "msg" }, (event: { payload?: Record<string, unknown> }) => {
          const payload = event?.payload;
          if (!payload || typeof payload.text !== "string" || payload.from === cfg.me.id) return;
          const text = payload.text.trim().slice(0, 500);
          if (!text) return;
          const message: ChatMessage = {
            id: typeof payload.id === "string" ? payload.id : `${Date.now()}-${Math.random()}`,
            mine: false,
            text,
            at: Date.now(),
          };
          setMessages((current) => [...current.slice(-(MAX_MESSAGES - 1)), message]);
        });
        channel.subscribe((state: string) => {
          if (cancelled) return;
          if (state === "SUBSCRIBED") {
            setStatus("connected");
            setLoading(false);
          } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT" || state === "CLOSED") {
            setStatus("error");
            setLoading(false);
          }
        });
      } catch {
        if (!cancelled) {
          setError("تعذّر الاتصال بخدمة الشات المؤقت. تحقق من الإنترنت وحاول مجددًا.");
          setLoading(false);
        }
      }
    };

    void connect();
    return () => {
      cancelled = true;
      configRef.current = null;
      const channel = channelRef.current;
      const client = clientRef.current;
      channelRef.current = null;
      clientRef.current = null;
      if (channel && client) {
        try {
          void client.removeChannel(channel);
        } catch {
          /* ignore */
        }
      }
    };
  }, [friend.friendshipId]);

  // الرسائل المؤقتة تختفي تلقائيًا بعد 10 دقائق.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setMessages((current) => current.filter((message) => Date.now() - message.at < MESSAGE_TTL_MS));
    }, 20_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages]);

  const send = useCallback(async () => {
    const compact = input.trim().slice(0, 500);
    if (!compact || sending || status !== "connected") return;
    const cfg = configRef.current;
    const channel = channelRef.current;
    if (!cfg || !channel) return;
    setSending(true);
    setNotice(null);
    const id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    try {
      const result = await channel.send({
        type: "broadcast",
        event: "msg",
        payload: { id, from: cfg.me.id, name: cfg.me.name, text: compact, at: Date.now() },
      });
      if (result === "timed out" || result === "error") {
        setNotice("تعذّر إرسال الرسالة — تحقق من الاتصال وحاول مجددًا.");
      } else {
        setMessages((current) => [...current.slice(-(MAX_MESSAGES - 1)), { id, mine: true, text: compact, at: Date.now() }]);
        setInput("");
      }
    } catch {
      setNotice("تعذّر إرسال الرسالة — تحقق من الاتصال وحاول مجددًا.");
    } finally {
      setSending(false);
    }
  }, [input, sending, status]);

  const friendName = config?.friend.name ?? friend.name;

  return (
    <div className="flex min-h-[28rem] flex-col">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={onBack} className={buttonStyles("ghost", "sm", "px-2")}>
          <ArrowRight className="h-4 w-4" />
          رجوع
        </button>
        <div className="flex min-w-0 items-center gap-2">
          <FriendAvatar name={friendName} picture={config?.friend.picture ?? friend.picture} size="sm" />
          <span className="truncate text-[14.5px] font-semibold text-white">{friendName}</span>
        </div>
      </div>

      <p className="mt-3 rounded-lg border border-gold/25 bg-gold/[0.05] px-3 py-2 text-[12.5px] leading-6 text-slate-400">
        <strong className="text-gold-light">شات مؤقت:</strong> الرسائل ما تنحفظ في قاعدة البيانات ولا على جهازك، وتختفي بعد 10 دقائق أو عند إغلاق المحادثة. بلا مرفقات.
      </p>

      {loading ? (
        <div className="flex flex-1 items-center justify-center gap-2 py-12 text-[13.5px] text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          نفتح قناة مؤقتة مع {friendName}…
        </div>
      ) : error ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-12 text-center">
          <p role="alert" className="max-w-sm text-[13.5px] leading-7 text-pen-dark">{error}</p>
          <button type="button" onClick={onBack} className={buttonStyles("secondary", "sm")}>رجوع</button>
        </div>
      ) : (
        <>
          {status === "error" ? (
            <p role="alert" className="mt-3 text-[13px] leading-6 text-pen-dark">
              انقطع الاتصال بالقناة المؤقتة. أغلق الشات وأعد فتحه.
            </p>
          ) : null}
          <div
            ref={listRef}
            aria-live="polite"
            className="mt-3 flex min-h-[15rem] flex-1 flex-col gap-2 overflow-y-auto rounded-xl border border-white/10 bg-black/10 p-3 sm:max-h-[46vh]"
          >
            {messages.length === 0 ? (
              <div className="m-auto max-w-xs py-8 text-center text-[13px] leading-7 text-slate-500">
                ما في رسائل بعد.
                <br />
                اكتب أول رسالة — وإذا صديقك مو متصل، الرسالة المؤقتة ما بتوصله.
              </div>
            ) : (
              messages.map((message) => (
                <div key={message.id} className={cn("flex", message.mine ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-[85%] rounded-2xl px-3.5 py-2 text-[13.5px] leading-7 shadow-sm",
                      message.mine
                        ? "rounded-ee-md bg-brand text-white"
                        : "rounded-es-md border border-white/10 bg-white/[0.07] text-slate-200",
                    )}
                  >
                    <p className="whitespace-pre-wrap break-words">{message.text}</p>
                    <p className={cn("mt-0.5 text-[10.5px]", message.mine ? "text-white/65" : "text-slate-500")}>
                      {new Date(message.at).toLocaleTimeString("ar-JO", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          {notice ? <p role="alert" className="mt-2 text-[12.5px] leading-6 text-pen-dark">{notice}</p> : null}

          <div className="mt-3 flex items-center gap-2">
            <label htmlFor="temporary-chat-input" className="sr-only">رسالة مؤقتة</label>
            <input
              id="temporary-chat-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
              maxLength={500}
              disabled={status !== "connected" || sending}
              placeholder="اكتب رسالة مؤقتة…"
              className={`${inputStyles} flex-1 text-[14px]`}
              autoComplete="off"
            />
            <button
              type="button"
              onClick={() => void send()}
              disabled={status !== "connected" || sending || input.trim().length === 0}
              className={buttonStyles("primary", "md", "shrink-0 px-4")}
              aria-label="إرسال الرسالة المؤقتة"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span className="hidden sm:inline">إرسال</span>
            </button>
          </div>
          <p className="mt-1.5 text-[11.5px] text-slate-500">500 حرف كحد أقصى · الرسائل مؤقتة وغير قابلة للاسترجاع.</p>
        </>
      )}
    </div>
  );
}
