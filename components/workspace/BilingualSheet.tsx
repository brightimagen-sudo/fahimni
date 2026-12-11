"use client";

import { MarkdownContent } from "./MarkdownContent";
import type { PageExplanation, StudySession } from "@/lib/types";

export interface ExportOptions {
  original: boolean;
  translation: boolean;
}

interface BilingualSheetProps {
  session: StudySession;
  translations: PageExplanation[];
  options: ExportOptions;
}

/** Print-only study notes: per page, the original text, its translation and the explanation. */
export function BilingualSheet({ session, translations, options }: BilingualSheetProps) {
  const title = session.fileName.replace(/\.pdf$/i, "");
  const translationByPage = new Map(translations.map((item) => [item.pageNumber, item]));
  const sourceByPage = new Map(session.pages.map((page) => [page.pageNumber, page]));

  return (
    <div className="bilingual-root print-only print-area">
      <div className="print-cover">
        <h1 className="text-[20pt] font-semibold leading-tight" dir="auto">
          ملاحظات دراسية: {title}
        </h1>
        <p className="mt-1 text-[10pt]">
          شرح{options.translation ? " وترجمة" : ""} للصفحات {session.selectedFrom}–{session.selectedTo} من «{session.fileName}».
        </p>
        <p className="mt-1 text-[9pt]">
          ملاحظات شخصية أعدّها طالب بمساعدة الذكاء الاصطناعي للمراجعة. ليست مادة رسمية، والمحاضرة الأصلية هي المرجع.
        </p>
      </div>

      {session.pageExplanations.map((item) => {
        const translation = translationByPage.get(item.pageNumber);
        const original = sourceByPage.get(item.pageNumber)?.text ?? "";
        return (
          <section key={item.pageNumber} className="bi-page" style={{ marginBottom: "18px" }}>
            <h2 className="text-[13pt] font-semibold">
              صفحة {item.pageNumber}
              {item.status === "done" && item.title ? ` — ${item.title}` : ""}
            </h2>

            {options.original && original.trim() ? (
              <div style={{ marginTop: "6px" }}>
                <p className="text-[9pt] font-semibold">النص الأصلي</p>
                <pre dir="auto" className="whitespace-pre-wrap font-sans text-[9.5pt] leading-[1.6]">
                  {original.trim()}
                </pre>
              </div>
            ) : null}

            {options.translation && translation?.status === "done" ? (
              <div style={{ marginTop: "6px" }}>
                <p className="text-[9pt] font-semibold">الترجمة</p>
                <MarkdownContent content={translation.content} />
              </div>
            ) : null}

            {item.status === "done" ? (
              <div style={{ marginTop: "6px" }}>
                <p className="text-[9pt] font-semibold">الشرح</p>
                <MarkdownContent content={item.content} />
              </div>
            ) : (
              <p className="text-[10pt]">لا يتوفر شرح لهذه الصفحة.</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
