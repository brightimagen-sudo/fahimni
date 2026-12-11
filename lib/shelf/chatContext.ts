import { selectRelevantPages } from "@/lib/pages";
import { buildDocumentText, clipDocumentText } from "@/lib/text";
import type { StudySession } from "@/lib/types";
import type { ChatContextPayload, ChatTurn } from "@/components/workspace/ChatBar";
import { buildLibraryContext } from "./search";
import type { BookFile, CatalogBook } from "./types";

const EXPLANATION_BUDGET = 8_000;

/** سياق الشات تحت الكتاب: نبذته وملخصه + أنسب صفحاته لسؤال الطالب (نصها وشرحها). */
export function buildBookChatContext(
  book: BookFile,
  session: StudySession,
  question: string,
  history: ChatTurn[],
): ChatContextPayload {
  const lastUser = history.filter((turn) => turn.role === "user").slice(-1)[0]?.content ?? "";
  const pages = selectRelevantPages(session.pages, `${question} ${lastUser}`, 20_000);
  const wanted = new Set(pages.map((page) => page.pageNumber));

  const explained = session.pageExplanations
    .filter((item) => item.status === "done" && wanted.has(item.pageNumber))
    .map((item) => `## صفحة ${item.pageNumber} — ${item.title}\n${item.content}`)
    .join("\n\n");

  const explanation = clipDocumentText(
    [book.overview && `### نبذة عن الكتاب\n${book.overview}`, book.summary && `### ملخص الكتاب\n${book.summary}`, explained]
      .filter(Boolean)
      .join("\n\n"),
    EXPLANATION_BUDGET,
  ).text;

  const meta = book.meta;
  return {
    documentText: buildDocumentText(pages),
    explanation,
    fileName: `${meta.title}${meta.titleEn ? ` (${meta.titleEn})` : ""}`,
    extraContext: [
      `هذا كتاب من مكتبة فَهِّمني. المادة: ${meta.subject}.`,
      meta.description && `وصف الكتاب: ${meta.description}`,
      "أجب من مادة هذا الكتاب أولًا واذكر رقم الصفحة (ص N). إن كان السؤال خارج الكتاب فاذكر ذلك بوضوح.",
    ]
      .filter(Boolean)
      .join("\n"),
    sources: pages.length <= 4 ? pages.map((page) => ({ title: meta.title, page: page.pageNumber })) : undefined,
  };
}

/** سياق الشات العام «اسأل المكتبة»: يبحث في كل الكتب ويستشهد باسم الكتاب والصفحة. */
export async function resolveLibraryChat(
  question: string,
  books: CatalogBook[],
  history: ChatTurn[],
): Promise<ChatContextPayload> {
  const lastUser = history.filter((turn) => turn.role === "user").slice(-1)[0]?.content ?? "";
  const context = await buildLibraryContext(`${question} ${lastUser}`.trim(), books);
  return {
    documentText: context.documentText,
    explanation: context.explanation,
    fileName: "مكتبة فَهِّمني",
    extraContext: [
      "أنت تجيب من مكتبة تضم عدة كتب دراسية. الصفحات المرفقة أُخذت من أنسب الكتب لسؤال الطالب.",
      "اذكر اسم الكتاب ورقم الصفحة عند كل معلومة تأخذها منه، بصيغة (اسم الكتاب — ص N).",
      "إن لم تجد الجواب في الصفحات المرفقة فقل ذلك، ووجّه الطالب إلى الكتاب الأنسب من قائمة الكتب إن وُجد.",
    ].join("\n"),
    sources: context.sources.slice(0, 6),
  };
}
