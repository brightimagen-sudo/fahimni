"use client";

import { memo, type CSSProperties, type ReactNode } from "react";
import { BookGlyph } from "./BookIcon";
import type { CatalogBook } from "@/lib/shelf/types";
import { cn } from "@/lib/utils";

export interface BookDims {
  /** الارتفاع */
  h: number;
  /** سُمك الكتاب (عرض الكعب) */
  t: number;
  /** عرض الغلاف (عمق الكتاب على الرف) */
  w: number;
}

function hash(text: string): number {
  let value = 5381;
  for (let i = 0; i < text.length; i += 1) value = ((value << 5) + value + text.charCodeAt(i)) | 0;
  return value >>> 0;
}

/** مقاسات كتاب على الرف: السُّمك من عدد الصفحات، وتفاوت بسيط في الارتفاع كما في الواقع. */
export function bookDims(book: CatalogBook, scale = 1): BookDims {
  const pages = book.stats.pageCount;
  const variance = hash(book.id) % 34;
  return {
    h: Math.round((196 + variance) * scale),
    t: Math.round(Math.min(78, Math.max(40, 38 + pages * 0.9)) * scale),
    w: Math.round(138 * scale),
  };
}

/** يُغمّق لونًا hex بنسبة معيّنة (للتدرّج والظل). */
export function shade(hex: string, amount: number): string {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0");
  const num = Number.parseInt(full.slice(0, 6), 16);
  const channel = (shift: number) => {
    const value = (num >> shift) & 255;
    const next = amount >= 0 ? value + (255 - value) * amount : value * (1 + amount);
    return Math.max(0, Math.min(255, Math.round(next)));
  };
  return `rgb(${channel(16)}, ${channel(8)}, ${channel(0)})`;
}

export type BookPose = "shelf" | "hover" | "pulled" | "cover";

interface Book3DProps {
  book: CatalogBook;
  dims: BookDims;
  pose?: BookPose;
  /** تقدّم القراءة 0–100 لعرض شريط على الكعب. */
  progress?: number;
  favorite?: boolean;
  /** إمالة إضافية (درجات) لتتبّع المؤشر في الغلاف الكبير. */
  tiltY?: number;
  tiltX?: number;
  className?: string;
  children?: ReactNode;
}

/**
 * كتاب ثلاثي الأبعاد بـ CSS فقط: كعب يواجه المشاهد على الرف، وغلاف أمامي يظهر عند سحب الكتاب.
 * الإحداثيات: x = السُّمك، y = الارتفاع، z = عمق الكتاب (عرض الغلاف).
 */
export const Book3D = memo(function Book3D({
  book,
  dims,
  pose = "shelf",
  progress = 0,
  favorite,
  tiltX = 0,
  tiltY = 0,
  className,
}: Book3DProps) {
  const base = book.color;
  const style = {
    "--bk-h": `${dims.h}px`,
    "--bk-t": `${dims.t}px`,
    "--bk-w": `${dims.w}px`,
    "--bk-c": base,
    "--bk-c-light": shade(base, 0.22),
    "--bk-c-dark": shade(base, -0.32),
    "--bk-tilt-y": `${tiltY}deg`,
    "--bk-tilt-x": `${tiltX}deg`,
  } as CSSProperties;

  const coverTitleSize = Math.max(13, Math.round(dims.w * 0.125));

  return (
    <div className={cn("bk", className)} data-pose={pose} style={style}>
      <div className="bk-body">
        {/* الكعب — يواجه المشاهد على الرف */}
        <div className="bk-face bk-spine">
          <span className="bk-spine-band bk-spine-band-top" />
          <BookGlyph name={book.icon} className="bk-spine-icon" strokeWidth={1.7} />
          <span dir="auto" className="bk-spine-title font-display">
            {book.title}
          </span>
          <span className="bk-spine-subject" dir="auto">
            {book.subject}
          </span>
          <span className="bk-spine-pages" dir="ltr">
            {book.stats.pageCount}
          </span>
          <span className="bk-spine-band bk-spine-band-bottom" />
          {progress > 0 ? (
            <span className="bk-spine-progress" aria-hidden="true">
              <span style={{ height: `${Math.min(100, progress)}%` }} />
            </span>
          ) : null}
          {favorite ? <span className="bk-ribbon" aria-hidden="true" /> : null}
          {book.sample ? <span className="bk-sample">نموذج</span> : null}
        </div>

        {/* الغلاف الأمامي */}
        <div className="bk-face bk-cover">
          <span className="bk-cover-hinge" />
          <span className="bk-cover-frame" />
          <span className="bk-cover-subject" dir="auto">
            {book.subject}
          </span>
          <BookGlyph name={book.icon} className="bk-cover-icon" strokeWidth={1.25} />
          <span className="bk-cover-title font-display" dir="auto" style={{ fontSize: coverTitleSize }}>
            {book.title}
          </span>
          {book.titleEn ? (
            <span className="bk-cover-title-en" dir="ltr">
              {book.titleEn}
            </span>
          ) : null}
          <span className="bk-cover-foot">
            <span className="font-display">فَهِّمني</span>
            <span dir="ltr">{book.stats.pageCount} p</span>
          </span>
          {favorite ? <span className="bk-ribbon bk-ribbon-cover" aria-hidden="true" /> : null}
          {book.sample ? <span className="bk-sample bk-sample-cover">نموذج</span> : null}
        </div>

        {/* الغلاف الخلفي */}
        <div className="bk-face bk-back" />
        {/* حافة الورق المقابلة للكعب */}
        <div className="bk-face bk-edge" />
        {/* أعلى الكتاب وأسفله: حواف الورق */}
        <div className="bk-face bk-top" />
        <div className="bk-face bk-bottom" />
      </div>
    </div>
  );
});
