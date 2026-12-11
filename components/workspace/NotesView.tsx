"use client";

import { useMemo } from "react";
import { Bookmark, Download, NotebookPen, Trash2 } from "lucide-react";
import type { ShelfStore } from "@/lib/shelf/store";
import type { PageExplanation } from "@/lib/types";
import { buttonStyles } from "@/lib/ui";
import { downloadTextFile, safeFileName } from "@/lib/utils";

interface NotesViewProps {
  bookId: string;
  bookTitle: string;
  items: PageExplanation[];
  store: ShelfStore;
  onGoToPage: (page: number) => void;
  onNotify: (message: string, tone?: "success" | "error") => void;
}

/** كل علاماتك وملاحظاتك في الكتاب في مكان واحد. */
export function NotesView({ bookId, bookTitle, items, store, onGoToPage, onNotify }: NotesViewProps) {
  const bookmarks = store.state.bookmarks[bookId] ?? [];
  const notes = store.state.notes[bookId] ?? {};

  const rows = useMemo(() => {
    const pages = new Set<number>([...bookmarks, ...Object.keys(notes).map(Number)]);
    return [...pages]
      .sort((a, b) => a - b)
      .map((page) => ({
        page,
        title: items.find((item) => item.pageNumber === page)?.title ?? `صفحة ${page}`,
        marked: bookmarks.includes(page),
        note: notes[String(page)] ?? "",
      }));
  }, [bookmarks, items, notes]);

  const download = () => {
    const body = rows
      .map((row) => `## صفحة ${row.page} — ${row.title}${row.marked ? " 🔖" : ""}\n\n${row.note || "_علامة بلا ملاحظة_"}\n`)
      .join("\n");
    downloadTextFile(`${safeFileName(bookTitle)}-ملاحظاتي.md`, `# ملاحظاتي — ${bookTitle}\n\n${body}`);
    onNotify("نُزّلت ملاحظاتك");
  };

  return (
    <div className="space-y-4" data-testid="notes-view">
      <section className="sheet p-5 sm:p-6">
        <h2 className="font-display text-[1.6rem] font-bold leading-snug text-slate-100">ملاحظاتي وعلاماتي</h2>
        <p className="mt-1 text-[14px] leading-7 text-slate-500">
          تُحفظ في هذا المتصفح فقط ولا تُرسل لأي جهة. أضف علامة أو ملاحظة من أسفل أي صفحة في تبويب «الشرح».
        </p>
        {rows.length > 0 ? (
          <button type="button" onClick={download} className={buttonStyles("secondary", "sm", "mt-4")}>
            <Download className="h-4 w-4" />
            تنزيل ملاحظاتي
          </button>
        ) : null}
      </section>

      {rows.length === 0 ? (
        <p className="sheet flex items-start gap-3 p-5 text-[14.5px] leading-8 text-slate-500" role="status">
          <NotebookPen className="mt-1.5 h-4 w-4 shrink-0" />
          لا علامات ولا ملاحظات بعد. بعد قراءة صفحة اضغط «ضع علامة» أو «أضف ملاحظة».
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.page} className="sheet p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onGoToPage(row.page)}
                  className="focus-ring flex min-w-0 items-center gap-2 text-start text-[15.5px] font-semibold text-white hover:text-brand"
                >
                  {row.marked ? <Bookmark className="h-4 w-4 shrink-0 fill-[#B45309] text-[#B45309]" /> : null}
                  <span className="truncate">
                    صفحة {row.page} — {row.title}
                  </span>
                </button>
                <div className="flex shrink-0 gap-1">
                  {row.marked ? (
                    <button
                      type="button"
                      onClick={() => store.toggleBookmark(bookId, row.page)}
                      className="focus-ring rounded-md px-2 py-1 text-[12.5px] text-slate-500 hover:text-white"
                    >
                      أزل العلامة
                    </button>
                  ) : null}
                  {row.note ? (
                    <button
                      type="button"
                      onClick={() => store.setNote(bookId, row.page, "")}
                      className="focus-ring grid h-8 w-8 place-items-center rounded-md text-slate-500 hover:bg-rose-400/10 hover:text-rose-600"
                      aria-label="احذف الملاحظة"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </div>
              {row.note ? (
                <p className="mt-2 whitespace-pre-wrap rounded-md bg-[#FFFBE6] px-3.5 py-2.5 text-[14.5px] leading-8 text-slate-200" dir="auto">
                  {row.note}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
