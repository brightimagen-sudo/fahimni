"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, Loader2, MessageCircle, RefreshCw, UserMinus, UserPlus, Users, X } from "lucide-react";
import { FriendAvatar } from "./FriendAvatar";
import { TemporaryChat } from "./TemporaryChat";
import { useFriends, type FriendItem, type FriendPresence } from "./FriendsProvider";
import { buttonStyles, inputStyles } from "@/lib/ui";
import { cn } from "@/lib/utils";

const STATUS_META: Record<FriendPresence, { label: string; dot: string; text: string }> = {
  studying: { label: "يدرس الآن", dot: "bg-tick animate-pulse", text: "text-tick" },
  online: { label: "متصل", dot: "bg-gold-light", text: "text-gold-light" },
  offline: { label: "غير متصل", dot: "bg-slate-600", text: "text-slate-500" },
};

function StatusLine({ friend, className }: { friend: FriendItem; className?: string }) {
  const meta = STATUS_META[friend.status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[12px]", meta.text, className)}>
      <span className={cn("h-2 w-2 rounded-full", meta.dot)} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

function FriendRow({
  friend,
  onChat,
  onRemove,
  busy,
  outgoing = false,
}: {
  friend: FriendItem;
  onChat?: () => void;
  onRemove: () => void;
  busy: boolean;
  outgoing?: boolean;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <FriendAvatar name={friend.name} picture={friend.picture} />
        <div className="min-w-0">
          <p className="truncate text-[14px] font-medium text-white" dir="auto">{friend.name}</p>
          {outgoing ? (
            <p className="text-[12px] text-slate-500">بانتظار موافقة صديقك</p>
          ) : (
            <StatusLine friend={friend} />
          )}
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        {onChat ? (
          <button type="button" onClick={onChat} className={buttonStyles("secondary", "sm", "px-2.5")} title="شات مؤقت لا يُحفظ">
            <MessageCircle className="h-3.5 w-3.5" />
            شات مؤقت
          </button>
        ) : null}
        <button
          type="button"
          onClick={onRemove}
          disabled={busy}
          className={buttonStyles("ghost", "sm", "px-2 text-slate-500 hover:text-pen-dark")}
          title={outgoing ? "إلغاء الطلب" : "إزالة الصديق"}
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : outgoing ? <X className="h-3.5 w-3.5" /> : <UserMinus className="h-3.5 w-3.5" />}
          {outgoing ? "إلغاء" : "إزالة"}
        </button>
      </div>
    </li>
  );
}

/** نافذة الأصدقاء: إضافة بالبريد، طلبات واردة/مرسلة، حالة «يدرس الآن/متصل/غير متصل»، وشات مؤقت. */
export function FriendsPanel() {
  const { isOpen, close, data, loading, error, refresh } = useFriends();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [chatWith, setChatWith] = useState<FriendItem | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setEmail("");
      setBusy(null);
      setNotice(null);
      setChatWith(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (chatWith) setChatWith(null);
      else close();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [isOpen, chatWith, close]);

  if (!isOpen) return null;

  const act = async (payload: Record<string, unknown>, key: string): Promise<{ ok?: boolean; message?: string } | null> => {
    setBusy(key);
    setNotice(null);
    try {
      const response = await fetch("/api/friends", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string };
      if (!response.ok || !result.ok) {
        setNotice({ tone: "error", text: result.error ?? "تعذّر تنفيذ الطلب. أعد المحاولة." });
        return null;
      }
      setNotice({ tone: "success", text: result.message ?? "تم." });
      await refresh();
      return result;
    } catch {
      setNotice({ tone: "error", text: "تعذّر الاتصال بالخادم. تحقق من الإنترنت وأعد المحاولة." });
      return null;
    } finally {
      setBusy(null);
    }
  };

  const addFriend = async (event: FormEvent) => {
    event.preventDefault();
    const target = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      setNotice({ tone: "error", text: "اكتب بريد صديقك على جوجل بشكل صحيح." });
      return;
    }
    const result = await act({ action: "request", email: target }, "add");
    if (result) setEmail("");
  };

  const removeFriend = async (friend: FriendItem, outgoing = false) => {
    const question = outgoing ? "إلغاء طلب الصداقة؟" : "تأكيد إزالة الصديق من قائمتك؟";
    if (typeof window !== "undefined" && !window.confirm(question)) return;
    await act({ action: "remove", friendshipId: friend.friendshipId }, `remove-${friend.friendshipId}`);
  };

  const friends = data?.friends ?? [];
  const incoming = data?.incoming ?? [];
  const outgoing = data?.outgoing ?? [];
  const studyingNames = friends.filter((friend) => friend.status === "studying").map((friend) => friend.name.split(" ")[0]);

  return (
    <div
      className="no-print fixed inset-0 z-[125] flex items-end justify-center bg-[#0A0F1E]/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="friends-dialog-title"
        className="sheet max-h-[93dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-white/15 p-5 text-white shadow-lift sm:rounded-2xl sm:p-6"
      >
        {chatWith ? (
          <TemporaryChat friend={chatWith} onBack={() => setChatWith(null)} />
        ) : (
          <>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="friends-dialog-title" className="font-display flex items-center gap-2 text-[1.55rem] font-bold leading-snug">
                  <Users className="h-5 w-5 text-brand-soft" aria-hidden="true" />
                  أصدقائي
                </h2>
                <p className="mt-1 text-[13.5px] leading-7 text-slate-400">
                  تابع مين من أصدقائك يدرس الآن، وحرّك نفسك معهم 💪
                </p>
              </div>
              <button type="button" onClick={close} aria-label="إغلاق قائمة الأصدقاء" className="focus-ring rounded-md p-1.5 text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            {notice ? (
              <p
                role={notice.tone === "error" ? "alert" : "status"}
                className={cn(
                  "mt-4 rounded-xl border px-4 py-3 text-[13.5px] leading-7",
                  notice.tone === "success" ? "border-tick/35 bg-tick/[0.08] text-slate-100" : "border-pen/40 bg-pen/[0.08] text-pen-dark",
                )}
              >
                {notice.text}
              </p>
            ) : null}

            {!data && loading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-[14px] text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" />
                نحمّل أصدقاءك…
              </div>
            ) : !data && error ? (
              <div className="py-10 text-center">
                <p role="alert" className="text-[14px] leading-7 text-pen-dark">{error}</p>
                <button type="button" onClick={() => void refresh()} className={buttonStyles("secondary", "sm", "mt-3")}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  إعادة المحاولة
                </button>
              </div>
            ) : data ? (
              <>
                {incoming.length > 0 ? (
                  <div className="mt-5">
                    <h3 className="text-[14px] font-semibold text-white">طلبات صداقة جديدة ({incoming.length})</h3>
                    <ul className="mt-2 divide-y divide-white/10 rounded-xl border border-gold/25 bg-gold/[0.04]">
                      {incoming.map((friend) => (
                        <li key={friend.friendshipId} className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <FriendAvatar name={friend.name} picture={friend.picture} />
                            <div className="min-w-0">
                              <p className="truncate text-[14px] font-medium text-white" dir="auto">{friend.name}</p>
                              <p className="text-[12px] text-slate-500">يريد إضافتك كصديق</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void act({ action: "respond", friendshipId: friend.friendshipId, accept: true }, `accept-${friend.friendshipId}`)}
                              disabled={Boolean(busy)}
                              className={buttonStyles("primary", "sm", "px-3")}
                            >
                              {busy === `accept-${friend.friendshipId}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                              قبول
                            </button>
                            <button
                              type="button"
                              onClick={() => void act({ action: "respond", friendshipId: friend.friendshipId, accept: false }, `decline-${friend.friendshipId}`)}
                              disabled={Boolean(busy)}
                              className={buttonStyles("ghost", "sm", "px-2.5")}
                            >
                              رفض
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <form onSubmit={(event) => void addFriend(event)} className="mt-5 rounded-xl border border-white/10 bg-white/[0.025] p-4">
                  <label htmlFor="friend-email" className="flex items-center gap-2 text-[14px] font-semibold text-white">
                    <UserPlus className="h-4 w-4 text-brand-soft" />
                    أضف صديقًا
                  </label>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      id="friend-email"
                      type="email"
                      dir="ltr"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="friend@gmail.com"
                      className={`${inputStyles} min-w-[12rem] flex-1 text-[14px]`}
                      autoComplete="off"
                    />
                    <button type="submit" disabled={busy === "add"} className={buttonStyles("primary", "md", "shrink-0 px-4")}>
                      {busy === "add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                      أرسل طلب
                    </button>
                  </div>
                  <p className="mt-2 text-[12px] leading-6 text-slate-500">
                    اكتب بريد صديقك على جوجل. لازم يكون سجّل دخول فَهِّمني بجوجل مرة على الأقل.
                  </p>
                </form>

                {outgoing.length > 0 ? (
                  <div className="mt-5">
                    <h3 className="text-[13.5px] font-semibold text-slate-300">طلبات مرسلة ({outgoing.length})</h3>
                    <ul className="mt-2 divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.02]">
                      {outgoing.map((friend) => (
                        <FriendRow
                          key={friend.friendshipId}
                          friend={friend}
                          outgoing
                          busy={busy === `remove-${friend.friendshipId}`}
                          onRemove={() => void removeFriend(friend, true)}
                        />
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="mt-5 flex items-center justify-between gap-2">
                  <h3 className="text-[14px] font-semibold text-white">أصدقاؤك ({friends.length})</h3>
                  <span className="text-[12px] text-slate-500">حالة الأصدقاء تتحدّث تلقائيًا</span>
                </div>

                {friends.length === 0 ? (
                  <div className="mt-2 rounded-xl border border-dashed border-white/15 px-4 py-7 text-center">
                    <p className="text-[13.5px] leading-7 text-slate-400">
                      لسا ما عندك أصدقاء بالقائمة.
                      <br />
                      أضف صديقك ببريده، ولما يدرس رح تشوفه <span className="font-medium text-tick">🟢 يدرس الآن</span> — Motivation مضمون!
                    </p>
                  </div>
                ) : (
                  <div className="mt-2">
                    <p className="mb-2 rounded-lg border border-tick/25 bg-tick/[0.05] px-3 py-2 text-[12.5px] leading-6 text-slate-300">
                      {studyingNames.length > 0
                        ? <>🔥 <strong className="text-tick">{studyingNames.slice(0, 3).join("، ")}{studyingNames.length > 3 ? " وغيرهم" : ""}</strong> {studyingNames.length > 1 ? "يدرسون الآن" : "يدرس الآن"} — لحّق فيهم وابدأ محاضرة!</>
                        : "ما في حدا من أصدقائك يدرس هلق — كن أول واحد يبلّش وخلّيهم يلحقوا فيك 🔥"}
                    </p>
                    <ul className="divide-y divide-white/10 rounded-xl border border-white/10 bg-white/[0.02]">
                      {friends.map((friend) => (
                        <FriendRow
                          key={friend.friendshipId}
                          friend={friend}
                          onChat={() => {
                            setNotice(null);
                            setChatWith(friend);
                          }}
                          onRemove={() => void removeFriend(friend)}
                          busy={busy === `remove-${friend.friendshipId}`}
                        />
                      ))}
                    </ul>
                  </div>
                )}

                <p className="mt-4 text-[11.5px] leading-6 text-slate-500">
                  «الشات المؤقت» ما بيحفظ رسائل — بتختفي تلقائيًا، عشان ما تأثر على مساحة جهازك ولا قاعدة البيانات.
                </p>
              </>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
