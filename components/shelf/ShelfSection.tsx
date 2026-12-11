"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence } from "framer-motion";
import { ArrowUpLeft, BookOpen, Flame, Library as LibraryIcon, Loader2, MessageCircleQuestion, Search, Star, X } from "lucide-react";
import { Book3D, bookDims, type BookDims } from "./Book3D";
import { BookStage, type OpenOptions } from "./BookStage";
import { ChatBar } from "@/components/workspace/ChatBar";
import { loadCatalog } from "@/lib/shelf/catalog";
import { resolveLibraryChat } from "@/lib/shelf/chatContext";
import { bookMatches, loadSearchIndex, normalize, searchPages, tokenize, type PageHit } from "@/lib/shelf/search";
import { bookProgressPercent, useShelfState } from "@/lib/shelf/store";
import type { CatalogBook, ShelfCatalog, ShelfCategory } from "@/lib/shelf/types";
import { buttonStyles } from "@/lib/ui";
import { cn } from "@/lib/utils";

interface ShelfSectionProps {
  onOpenBook: (book: CatalogBook, options?: OpenOptions) => void;
}

type Sort = "newest" | "name" | "progress";
type Filter = "all" | "favorites" | string;

const GAP = 5;

interface Placed {
  book: CatalogBook;
  dims: BookDims;
}

function packRows(items: Placed[], capacity: number): Placed[][] {
  const rows: Placed[][] = [];
  let row: Placed[] = [];
  let used = 0;
  for (const item of items) {
    const need = item.dims.t + GAP;
    if (row.length > 0 && used + need > capacity) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push(item);
    used += need;
  }
  if (row.length) rows.push(row);
  return rows;
}

function highlight(text: string, query: string) {
  const tokens = tokenize(query);
  if (tokens.length === 0) return text;
  const normalized = normalize(text);
  const marks: Array<[number, number]> = [];
  for (const token of tokens) {
    let from = 0;
    for (;;) {
      const at = normalized.indexOf(token, from);
      if (at < 0) break;
      marks.push([at, at + token.length]);
      from = at + token.length;
    }
  }
  if (marks.length === 0) return text;
  marks.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const mark of marks) {
    const last = merged[merged.length - 1];
    if (last && mark[0] <= last[1]) last[1] = Math.max(last[1], mark[1]);
    else merged.push([...mark]);
  }
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  merged.forEach(([start, end], index) => {
    if (start > cursor) parts.push(text.slice(cursor, start));
    parts.push(
      <mark key={index} className="rounded-[2px] bg-marker px-0.5 text-inherit">
        {text.slice(start, end)}
      </mark>,
    );
    cursor = end;
  });
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

/** الرف: كتب ثلاثية الأبعاد مجمّعة حسب المادة، يخرج منها الكتاب المختار ويظهر تحته الشات. */
export function ShelfSection({ onOpenBook }: ShelfSectionProps) {
  const store = useShelfState();
  const [catalog, setCatalog] = useState<ShelfCatalog | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [askOpen, setAskOpen] = useState(false);
  const [hits, setHits] = useState<PageHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [width, setWidth] = useState(960);
  const caseRef = useRef<HTMLDivElement>(null);
  const stageAnchor = useRef<HTMLDivElement>(null);
  const deepLinkDone = useRef(false);

  useEffect(() => {
    let alive = true;
    loadCatalog()
      .then((data) => alive && setCatalog(data))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const node = caseRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, [catalog]);

  const setUrlBook = useCallback((id: string | null) => {
    try {
      const url = new URL(window.location.href);
      if (id) url.searchParams.set("book", id);
      else url.searchParams.delete("book");
      window.history.replaceState(null, "", `${url.pathname}${url.search}${id ? "#shelf" : url.hash}`);
    } catch {
      // بيئة لا تسمح بتعديل العنوان
    }
  }, []);

  const select = useCallback(
    (id: string) => {
      setSelectedId(id);
      setUrlBook(id);
      store.touchBook(id);
      window.setTimeout(() => {
        const node = stageAnchor.current;
        if (!node) return;
        const rect = node.getBoundingClientRect();
        if (rect.top > window.innerHeight * 0.55) {
          node.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
        }
      }, 520);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setUrlBook],
  );

  const deselect = useCallback(() => {
    setSelectedId(null);
    setUrlBook(null);
  }, [setUrlBook]);

  // رابط مباشر ?book=…: يخرج الكتاب من الرف عند فتح الصفحة
  useEffect(() => {
    if (!catalog || deepLinkDone.current) return;
    deepLinkDone.current = true;
    const id = new URLSearchParams(window.location.search).get("book");
    if (id && catalog.books.some((book) => book.id === id)) {
      setSelectedId(id);
      window.setTimeout(() => document.getElementById("shelf")?.scrollIntoView({ behavior: "auto", block: "start" }), 120);
    }
  }, [catalog]);

  // بحث داخل الصفحات
  useEffect(() => {
    const trimmed = query.trim();
    if (tokenize(trimmed).length === 0) {
      setHits([]);
      setSearching(false);
      return;
    }
    let alive = true;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const index = await loadSearchIndex();
      if (!alive) return;
      setHits(searchPages(index, trimmed, 8));
      setSearching(false);
    }, 180);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const categories = useMemo<ShelfCategory[]>(() => {
    if (!catalog) return [];
    const known = new Map(catalog.categories.map((category) => [category.id, category]));
    for (const book of catalog.books) {
      if (!known.has(book.categoryId)) known.set(book.categoryId, { id: book.categoryId, title: book.categoryId });
    }
    return [...known.values()]
      .filter((category) => catalog.books.some((book) => book.categoryId === category.id))
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  }, [catalog]);

  const byId = useMemo(() => new Map((catalog?.books ?? []).map((book) => [book.id, book])), [catalog]);
  const hitBooks = useMemo(() => new Set(hits.map((hit) => hit.bookId)), [hits]);

  const visible = useMemo(() => {
    if (!catalog) return [];
    const trimmed = query.trim();
    let list = catalog.books.filter((book) => {
      if (filter === "favorites") return store.state.favorites.includes(book.id);
      if (filter !== "all") return book.categoryId === filter;
      return true;
    });
    if (trimmed) list = list.filter((book) => bookMatches(book, trimmed) || hitBooks.has(book.id));
    const sorted = [...list];
    if (sort === "name") sorted.sort((a, b) => a.title.localeCompare(b.title, "ar"));
    else if (sort === "progress")
      sorted.sort(
        (a, b) =>
          bookProgressPercent(store.state.progress[b.id], b.stats.pageCount) -
          bookProgressPercent(store.state.progress[a.id], a.stats.pageCount),
      );
    else sorted.sort((a, b) => b.addedAt.localeCompare(a.addedAt));
    return sorted;
  }, [catalog, filter, hitBooks, query, sort, store.state.favorites, store.state.progress]);

  const scale = width < 420 ? 0.72 : width < 680 ? 0.86 : 1;
  const innerPad = Math.min(26, Math.max(10, width * 0.024));
  const capacity = Math.max(180, width - innerPad * 2 - 4);

  const groups = useMemo(() => {
    const result: Array<{ category: ShelfCategory; rows: Placed[][]; total: number }> = [];
    for (const category of categories) {
      const items = visible
        .filter((book) => book.categoryId === category.id)
        .map((book) => ({ book, dims: bookDims(book, scale) }));
      if (items.length === 0) continue;
      result.push({ category, rows: packRows(items, capacity - 70 * scale), total: items.length });
    }
    return result;
  }, [categories, visible, scale, capacity]);

  const selected = selectedId ? byId.get(selectedId) ?? null : null;
  const selectedCategory = selected ? categories.find((category) => category.id === selected.categoryId) : undefined;

  const continueBook = useMemo(() => {
    if (!catalog) return null;
    const entries = catalog.books
      .map((book) => ({ book, progress: store.state.progress[book.id] }))
      .filter((entry) => entry.progress && (entry.progress.lastPage || entry.progress.read.length > 0) && entry.progress.lastOpened)
      .sort((a, b) => (b.progress?.lastOpened ?? "").localeCompare(a.progress?.lastOpened ?? ""));
    return entries[0] ?? null;
  }, [catalog, store.state.progress]);

  const totalRead = useMemo(
    () => Object.values(store.state.progress).reduce((sum, item) => sum + item.read.length, 0),
    [store.state.progress],
  );

  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && selectedId) {
      deselect();
      return;
    }
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const buttons = [...(caseRef.current?.querySelectorAll<HTMLButtonElement>(".shelf-book-hit") ?? [])];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    const rtl = getComputedStyle(buttons[index]).direction === "rtl";
    const forward = (event.key === "ArrowLeft") === rtl;
    const next = buttons[index + (forward ? 1 : -1)];
    if (next) {
      event.preventDefault();
      next.focus();
    }
  };

  const filtersActive = filter !== "all" || query.trim().length > 0;
  const askQuestions = useMemo(
    () => [
      "لخّص لي أهم ما في المكتبة",
      "أي كتاب أبدأ به إن كان امتحاني قريبًا؟",
      ...(catalog?.books.slice(0, 2).map((book) => book.suggestedQuestions[0]).filter(Boolean) ?? []),
    ],
    [catalog],
  );

  return (
    <section id="shelf" className="scroll-mt-20 border-t border-white/[0.12]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-balance text-[2.2rem] font-bold leading-[1.45] text-white sm:text-[2.8rem]">
              مكتبة المواد
            </h2>
            <p className="mt-1 max-w-xl text-[15px] leading-8 text-slate-400">
              كتب جاهزة مشروحة ومترجمة. اسحب أي كتاب من الرف لتقرأ ملخصه، وتسأل المساعد عنه، وتختبر نفسك.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[13.5px] text-slate-500">
            {store.streak > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.16] bg-sheet px-2.5 py-1.5" title="أيام المذاكرة المتتالية">
                <Flame className="h-4 w-4 text-pen" />
                {store.streak} {store.streak === 1 ? "يوم" : "أيام"} متتالية
              </span>
            ) : null}
            {totalRead > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.16] bg-sheet px-2.5 py-1.5">
                <BookOpen className="h-4 w-4 text-brand" />
                {totalRead} صفحة أنهيتها
              </span>
            ) : null}
          </div>
        </div>

        {failed ? (
          <p className="mt-8 border-s-2 border-pen ps-4 text-[15px] leading-8 text-pen-dark">
            تعذّر تحميل المكتبة الآن. أعد تحميل الصفحة، وإن استمرت المشكلة فتأكد أن مجلد public/library منشور مع الموقع.
          </p>
        ) : !catalog ? (
          <div className="mt-8 flex items-center gap-2 text-[14px] text-slate-500" role="status">
            <Loader2 className="h-4 w-4 animate-spin" />
            نرتّب الكتب على الرف…
          </div>
        ) : catalog.books.length === 0 ? (
          <div className="sheet mt-8 p-6 text-[15px] leading-8 text-slate-400">
            الرف فارغ حاليًا. أضف أول كتاب بالأمر <code dir="ltr" className="rounded bg-white/[0.07] px-1.5">npm run library:add</code> وسيظهر هنا
            مباشرة. التفاصيل في ملف LIBRARY-GUIDE.md.
          </div>
        ) : (
          <>
            {/* أدوات الرف */}
            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <label className="relative min-w-[14rem] flex-1 sm:max-w-md">
                <span className="sr-only">ابحث في الكتب وصفحاتها</span>
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="ابحث عن كتاب أو مصطلح داخل الصفحات…"
                  className="focus-ring h-11 w-full rounded-md border border-white/20 bg-sheet ps-10 pe-3 text-[14.5px] text-slate-100 placeholder:text-slate-600 focus:border-brand"
                  data-testid="shelf-search"
                />
              </label>

              <label className="inline-flex items-center gap-2 text-[13.5px] text-slate-500">
                <span className="sr-only sm:not-sr-only">الترتيب</span>
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as Sort)}
                  className="focus-ring h-11 rounded-md border border-white/20 bg-sheet px-3 text-[14px] text-slate-200"
                >
                  <option value="newest">الأحدث</option>
                  <option value="name">حسب الاسم</option>
                  <option value="progress">الأكثر تقدمًا</option>
                </select>
              </label>

              <button
                type="button"
                onClick={() => setAskOpen((value) => !value)}
                aria-expanded={askOpen}
                className={buttonStyles(askOpen ? "primary" : "secondary", "md")}
                data-testid="ask-library"
              >
                <MessageCircleQuestion className="h-4 w-4" />
                اسأل المكتبة
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="تصفية الرفوف">
              <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
                الكل <span className="text-slate-500">{catalog.books.length}</span>
              </FilterChip>
              <FilterChip active={filter === "favorites"} onClick={() => setFilter("favorites")}>
                <Star className="h-3.5 w-3.5" />
                المفضلة <span className="text-slate-500">{store.state.favorites.filter((id) => byId.has(id)).length}</span>
              </FilterChip>
              {categories.map((category) => (
                <FilterChip key={category.id} active={filter === category.id} onClick={() => setFilter(category.id)}>
                  {category.title}{" "}
                  <span className="text-slate-500">{catalog.books.filter((book) => book.categoryId === category.id).length}</span>
                </FilterChip>
              ))}
            </div>

            {askOpen ? (
              <div className="mt-5" data-testid="library-chat">
                <ChatBar
                  variant="inline"
                  storageKey="library"
                  resolveContext={(question, history) => resolveLibraryChat(question, catalog.books, history)}
                  suggestions={askQuestions}
                  title="اسأل المكتبة"
                  subtitle="يبحث في كل الكتب ويجيبك مع اسم الكتاب ورقم الصفحة"
                  welcome="اسألني عن أي مفهوم أو مصطلح، وسأبحث في كتب المكتبة كلها وأجيبك مع ذكر الكتاب والصفحة."
                  placeholder="اسأل أي سؤال عن موادك…"
                  footerLabel={`${catalog.books.length} كتب`}
                  loadingLabel="أبحث في كتبك…"
                />
              </div>
            ) : null}

            {continueBook && !filtersActive ? (
              <button
                type="button"
                onClick={() => onOpenBook(continueBook.book, { tab: "explanation", page: continueBook.progress?.lastPage })}
                className="focus-ring sheet mt-5 flex w-full items-center gap-3 px-4 py-3 text-start transition hover:border-brand"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-brand/10 text-brand">
                  <ArrowUpLeft className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] text-slate-500">تابع من حيث توقفت</span>
                  <span className="block truncate text-[15.5px] font-semibold text-white">
                    {continueBook.book.title}
                    {continueBook.progress?.lastPage ? ` — صفحة ${continueBook.progress.lastPage}` : ""}
                  </span>
                </span>
                <span className="font-display text-[1.2rem] text-slate-500" dir="ltr">
                  {bookProgressPercent(continueBook.progress, continueBook.book.stats.pageCount)}%
                </span>
              </button>
            ) : null}

            {query.trim() ? (
              <div className="mt-5" aria-live="polite" data-testid="search-hits">
                <h3 className="text-[14px] font-semibold text-slate-200">
                  {searching ? "نبحث داخل الصفحات…" : hits.length > 0 ? `وجدنا ${hits.length} صفحة تحتوي بحثك` : "لا توجد صفحة تطابق بحثك"}
                </h3>
                {hits.length > 0 ? (
                  <ul className="sheet mt-2 divide-y divide-dashed divide-white/[0.15] overflow-hidden">
                    {hits.map((hit) => {
                      const book = byId.get(hit.bookId);
                      if (!book) return null;
                      return (
                        <li key={`${hit.bookId}-${hit.page}`}>
                          <button
                            type="button"
                            onClick={() => onOpenBook(book, { tab: "explanation", page: hit.page })}
                            className="focus-ring flex w-full items-start gap-3 px-4 py-3 text-start transition hover:bg-ink-900"
                          >
                            <span
                              className="mt-1 h-8 w-2 shrink-0 rounded-sm"
                              style={{ background: book.color }}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block text-[14.5px] font-semibold text-white">
                                {book.title} <span className="font-normal text-slate-500">· صفحة {hit.page} — {hit.title}</span>
                              </span>
                              <span className="mt-0.5 block text-[13.5px] leading-7 text-slate-400" dir="auto">
                                {highlight(hit.snippet, query)}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </div>
            ) : null}

            {/* الخزانة */}
            <div className="mt-7" ref={caseRef}>
              {visible.length === 0 ? (
                <div className="sheet p-6 text-[15px] leading-8 text-slate-400" role="status">
                  {filter === "favorites"
                    ? "لم تضف كتبًا إلى المفضلة بعد. افتح أي كتاب واضغط «أضف للمفضلة»."
                    : "لا يوجد كتاب يطابق بحثك على الرف."}{" "}
                  {filtersActive ? (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setFilter("all");
                      }}
                      className="text-brand underline underline-offset-4"
                    >
                      اعرض كل الكتب
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="bookcase" onKeyDown={moveFocus} data-testid="bookcase">
                  <div className="bookcase-inner">
                    {groups.map((group) =>
                      group.rows.map((row, rowIndex) => {
                        const rowHeight = Math.max(...row.map((item) => item.dims.h));
                        const used = row.reduce((sum, item) => sum + item.dims.t + GAP, 0);
                        const isLast = rowIndex === group.rows.length - 1;
                        const room = capacity - 70 * scale - used;
                        const showSlot = isLast && !query.trim() && filter !== "favorites" && room > 56 * scale;
                        return (
                          <div
                            key={`${group.category.id}-${rowIndex}`}
                            className="shelf-row"
                            style={{ "--row-h": `${rowHeight}px`, paddingInline: innerPad } as React.CSSProperties}
                          >
                            <div className="shelf-books">
                              {row.map(({ book, dims }) => {
                                const active = selectedId === book.id;
                                const hovered = hoverId === book.id && !active;
                                const percent = bookProgressPercent(store.state.progress[book.id], book.stats.pageCount);
                                return (
                                  <button
                                    key={book.id}
                                    type="button"
                                    className="shelf-book-hit"
                                    data-active={active}
                                    data-book={book.id}
                                    aria-pressed={active}
                                    aria-controls="book-stage"
                                    aria-label={`كتاب ${book.title} — ${book.subject}`}
                                    onClick={() => (active ? deselect() : select(book.id))}
                                    onPointerEnter={(event) => event.pointerType === "mouse" && setHoverId(book.id)}
                                    onPointerLeave={() => setHoverId((current) => (current === book.id ? null : current))}
                                    onFocus={() => setHoverId(book.id)}
                                    onBlur={() => setHoverId((current) => (current === book.id ? null : current))}
                                    style={{ width: dims.t, height: dims.h }}
                                  >
                                    <Book3D
                                      book={book}
                                      dims={dims}
                                      pose={active ? "pulled" : hovered ? "hover" : "shelf"}
                                      progress={percent}
                                      favorite={store.state.favorites.includes(book.id)}
                                    />
                                    <span className="shelf-tip" aria-hidden="true">
                                      <span className="block text-[12px] font-semibold text-[#8a5a00]">{book.subject}</span>
                                      <span className="mt-0.5 block text-[14px] font-bold leading-6">{book.title}</span>
                                      <span className="mt-1 line-clamp-3 block text-[12.5px] leading-6 text-slate-400">{book.description}</span>
                                      <span className="mt-1.5 block text-[12px] text-brand">اضغط ليخرج الكتاب من الرف</span>
                                    </span>
                                  </button>
                                );
                              })}
                              {showSlot ? (
                                <div
                                  className="shelf-slot"
                                  style={{ "--slot-h": `${Math.round(rowHeight * 0.86)}px`, "--slot-w": `${Math.round(54 * scale)}px` } as React.CSSProperties}
                                  aria-hidden="true"
                                >
                                  <span>كتاب قادم</span>
                                </div>
                              ) : null}
                            </div>
                            <div className="shelf-board">
                              {rowIndex === 0 ? (
                                <span className="shelf-plaque">
                                  {group.category.title}
                                  <small>{group.total} {group.total === 1 ? "كتاب" : "كتب"}</small>
                                </span>
                              ) : null}
                            </div>
                          </div>
                        );
                      }),
                    )}
                  </div>
                </div>
              )}
            </div>

            <div ref={stageAnchor}>
              <AnimatePresence mode="wait" initial={false}>
                {selected ? (
                  <BookStage
                    key={selected.id}
                    book={selected}
                    category={selectedCategory}
                    store={store}
                    scale={scale}
                    onOpen={onOpenBook}
                    onClose={deselect}
                  />
                ) : visible.length > 0 ? (
                  <p key="hint" className="mt-5 inline-flex items-center gap-2 text-[14px] text-slate-500">
                    <LibraryIcon className="h-4 w-4" />
                    اضغط على أي كتاب ليخرج من الرف ويظهر شرحه والشات تحته.
                  </p>
                ) : null}
              </AnimatePresence>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "focus-ring inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-[13.5px] transition-colors",
        active ? "border-brand bg-brand text-sheet [&_span]:text-sheet/80" : "border-white/[0.2] bg-sheet text-slate-300 hover:border-white/50",
      )}
    >
      {children}
    </button>
  );
}
