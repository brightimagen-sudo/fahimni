"use client";

import { useEffect, useRef, useState } from "react";
import { Bookmark, CheckCircle2, Circle, NotebookPen, Square, Volume2 } from "lucide-react";
import { hasVoice, plainText, speak, speechSupported } from "@/lib/shelf/speech";
import type { ShelfStore } from "@/lib/shelf/store";
import type { PageExplanation } from "@/lib/types";
import { cn } from "@/lib/utils";

interface BookPageToolsProps {
  bookId: string;
  item: PageExplanation;
  store: ShelfStore;
  onNotify: (message: string, tone?: "success" | "error") => void;
}

/** أدوات كل صفحة داخل الكتاب: علامة، «أنهيتها»، استماع، وملاحظة شخصية. */
export function BookPageTools({ bookId, item, store, onNotify }: BookPageToolsProps) {
  const page = item.pageNumber;
  const { state } = store;
  const bookmarked = (state.bookmarks[bookId] ?? []).includes(page);
  const done = (state.progress[bookId]?.read ?? []).includes(page);
  const savedNote = state.notes[bookId]?.[String(page)] ?? "";

  const [noteOpen, setNoteOpen] = useState(Boolean(savedNote));
  const [draft, setDraft] = useState(savedNote);
  const [speaking, setSpeaking] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);

  // آخر صفحة وصل إليها الطالب: الصفحة التي تمر بمنتصف الشاشة لثانية ونصف
  useEffect(() => {
    const node = rootRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    let seen: number | null = null;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (seen) window.clearTimeout(seen);
        if (entry.isIntersecting) {
          seen = window.setTimeout(() => store.setLastPage(bookId, page), 1500);
        }
      },
      { rootMargin: "-35% 0px -35% 0px" },
    );
    observer.observe(node);
    return () => {
      if (seen) window.clearTimeout(seen);
      observer.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId, page]);

  useEffect(() => () => stopRef.current?.(), []);
  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  const commitNote = (value: string) => {
    if (value !== savedNote) store.setNote(bookId, page, value);
  };

  const onDraft = (value: string) => {
    setDraft(value);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => commitNote(value), 700);
  };

  const toggleSpeech = () => {
    if (speaking) {
      stopRef.current?.();
      setSpeaking(false);
      return;
    }
    if (!speechSupported()) {
      onNotify("متصفحك لا يدعم القراءة الصوتية.", "error");
      return;
    }
    if (!hasVoice("ar")) onNotify("لم نجد صوتًا عربيًا على جهازك، قد تُقرأ الصفحة بصوت آخر.", "error");
    const text = `${item.title}. ${plainText(item.content)}`;
    setSpeaking(true);
    stopRef.current = speak(text, { onEnd: () => setSpeaking(false) });
  };

  const buttonBase =
    "focus-ring inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-[13.5px] transition-colors";

  return (
    <div ref={rootRef} className="border-t border-dashed border-white/[0.2] pt-3" data-testid={`page-tools-${page}`}>
      <div className="flex flex-wrap gap-2" role="group" aria-label={`أدوات الصفحة ${page}`}>
        <button
          type="button"
          onClick={() => {
            store.toggleRead(bookId, page);
            if (!done) onNotify(`أنهيت الصفحة ${page}`);
          }}
          aria-pressed={done}
          className={cn(buttonBase, done ? "border-tick bg-[#E6F4EC] text-[#0F5132]" : "border-white/25 bg-sheet text-slate-300 hover:border-white/50")}
        >
          {done ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
          {done ? "أنهيت هذه الصفحة" : "أنهيت الصفحة"}
        </button>

        <button
          type="button"
          onClick={() => store.toggleBookmark(bookId, page)}
          aria-pressed={bookmarked}
          className={cn(buttonBase, bookmarked ? "border-gold/60 bg-marker/60 text-[#111B34]" : "border-white/25 bg-sheet text-slate-300 hover:border-white/50")}
        >
          <Bookmark className={cn("h-4 w-4", bookmarked && "fill-[#B45309] text-[#B45309]")} />
          {bookmarked ? "علّمتها" : "ضع علامة"}
        </button>

        <button
          type="button"
          onClick={toggleSpeech}
          aria-pressed={speaking}
          className={cn(buttonBase, speaking ? "border-brand bg-brand/10 text-brand" : "border-white/25 bg-sheet text-slate-300 hover:border-white/50")}
        >
          {speaking ? <Square className="h-3.5 w-3.5 fill-current" /> : <Volume2 className="h-4 w-4" />}
          {speaking ? "أوقف القراءة" : "استمع"}
        </button>

        <button
          type="button"
          onClick={() => setNoteOpen((value) => !value)}
          aria-expanded={noteOpen}
          className={cn(buttonBase, savedNote ? "border-brand/40 text-brand" : "border-white/25 bg-sheet text-slate-300 hover:border-white/50")}
        >
          <NotebookPen className="h-4 w-4" />
          {savedNote ? "ملاحظتي" : "أضف ملاحظة"}
        </button>
      </div>

      {noteOpen ? (
        <label className="mt-3 block">
          <span className="sr-only">ملاحظتك على الصفحة {page}</span>
          <textarea
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
            onBlur={() => {
              if (timer.current) window.clearTimeout(timer.current);
              commitNote(draft);
            }}
            rows={3}
            maxLength={2000}
            placeholder="اكتب ما تريد أن تتذكره عن هذه الصفحة… تُحفظ تلقائيًا في هذا المتصفح."
            className="focus-ring w-full resize-y rounded-md border border-white/20 bg-[#FFFBE6] px-3.5 py-2.5 text-[14.5px] leading-8 text-slate-100 placeholder:text-slate-600 focus:border-brand"
            dir="auto"
          />
        </label>
      ) : null}
    </div>
  );
}
