import type { ExtractedPage } from "./types";
import { meaningfulLength } from "./text";

export interface PdfProgress {
  percent: number;
  label: string;
  phase: "loading" | "extracting" | "finishing";
  currentPage?: number;
  pageCount?: number;
}

export interface PdfExtractionResult {
  pages: ExtractedPage[];
  pageCount: number;
  warning?: string;
}

export type PdfErrorCode =
  | "EMPTY_FILE"
  | "INVALID_FILE"
  | "PASSWORD"
  | "SCANNED"
  | "WORKER"
  | "UNKNOWN";

export class PdfExtractionError extends Error {
  code: PdfErrorCode;

  constructor(message: string, code: PdfErrorCode) {
    super(message);
    this.name = "PdfExtractionError";
    this.code = code;
  }
}

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  hasEOL?: boolean;
}

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;

async function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

function cleanText(text: string): string {
  return text
    .replace(/\u00AD/g, "")
    .replace(/\uFB00/g, "ff")
    .replace(/\uFB01/g, "fi")
    .replace(/\uFB02/g, "fl")
    .replace(/\uFB03/g, "ffi")
    .replace(/\uFB04/g, "ffl")
    .replace(/\uFB05/g, "st")
    .replace(/\uFB06/g, "st")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function itemsToText(items: PdfTextItemLike[]): string {
  const lines: string[] = [];
  let current = "";
  let lastY: number | null = null;
  let lastXEnd: number | null = null;
  let lastHeight = 10;

  const flush = () => {
    const line = current.replace(/\s+/g, " ").trim();
    if (line) lines.push(line);
    current = "";
  };

  for (const item of items) {
    if (typeof item.str !== "string") continue;
    const str = item.str;
    const y: number | null = item.transform?.[5] ?? lastY;
    const x: number = item.transform?.[4] ?? 0;
    const height =
      typeof item.height === "number" && item.height > 0
        ? item.height
        : lastHeight;
    lastHeight = height;

    const yChanged =
      lastY !== null && y !== null && Math.abs(y - lastY) > Math.max(3, height * 0.4);

    if (yChanged) {
      flush();
      lastXEnd = null;
    }

    if (str.length > 0) {
      const gap =
        lastXEnd !== null && !yChanged ? Math.abs(x - lastXEnd) : 0;
      const shouldAddSpace =
        current.length > 0 &&
        !/\s$/.test(current) &&
        !/^\s/.test(str) &&
        gap > Math.max(1.5, height * 0.14);
      current += shouldAddSpace ? " " : "";
      current += str;
      lastXEnd =
        typeof item.width === "number" ? x + item.width : x + str.length * height * 0.5;
    }

    lastY = y;

    if (item.hasEOL) {
      flush();
      lastXEnd = null;
    }
  }

  flush();
  return cleanText(lines.join("\n"));
}

function toArabicError(error: unknown): PdfExtractionError {
  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name?: unknown }).name)
      : "";
  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error ?? "");

  console.error("[fahimni][pdf]", error);

  if (name === "PasswordException" || message.includes("password")) {
    return new PdfExtractionError(
      "هذا الملف محمي بكلمة مرور. احذف الحماية من الملف ثم حاول رفعه مرة أخرى.",
      "PASSWORD",
    );
  }

  if (name === "InvalidPDFException" || message.includes("invalid pdf")) {
    return new PdfExtractionError(
      "تعذّر قراءة هذا الملف كملف PDF صالح. تأكد من أن الملف غير تالف ثم حاول مجددًا.",
      "INVALID_FILE",
    );
  }

  if (
    message.includes("worker") ||
    message.includes("setting up fake worker") ||
    message.includes("failed to fetch dynamically imported module")
  ) {
    return new PdfExtractionError(
      "تعذّر تشغيل قارئ PDF داخل المتصفح. أعد تحميل الصفحة، وإن استمرت المشكلة أعد تشغيل التطبيق.",
      "WORKER",
    );
  }

  return new PdfExtractionError(
    "حدث خطأ غير متوقع أثناء استخراج النص من الملف. جرّب ملفًا آخر أو أعد المحاولة.",
    "UNKNOWN",
  );
}

export async function extractPdfText(
  file: File,
  onProgress?: (progress: PdfProgress) => void,
): Promise<PdfExtractionResult> {
  if (!file || file.size === 0) {
    throw new PdfExtractionError(
      "الملف فارغ أو تعذّرت قراءته. اختر ملف PDF يحتوي على محتوى.",
      "EMPTY_FILE",
    );
  }

  if (file.size > 50 * 1024 * 1024) {
    throw new PdfExtractionError(
      "حجم الملف أكبر من ٥٠ ميجابايت. قسّم المحاضرة إلى ملفات أصغر ثم حاول مجددًا.",
      "INVALID_FILE",
    );
  }

  const report = (progress: PdfProgress) => onProgress?.(progress);
  report({ percent: 3, label: "نفتح الملف ونقرأ بنيته…", phase: "loading" });

  const pdfjs = await loadPdfJs();
  const bytes = new Uint8Array(await file.arrayBuffer());

  if (bytes.byteLength === 0) {
    throw new PdfExtractionError(
      "الملف فارغ أو تعذّرت قراءته. اختر ملف PDF آخر.",
      "EMPTY_FILE",
    );
  }

  const loadingTask = pdfjs.getDocument({
    data: bytes,
    isEvalSupported: false,
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
  });

  loadingTask.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
    if (!total) return;
    const percent = Math.min(12, 4 + Math.round((loaded / total) * 8));
    report({ percent, label: "نفتح الملف ونقرأ بنيته…", phase: "loading" });
  };

  let pdf;
  try {
    pdf = await loadingTask.promise;
  } catch (error) {
    throw toArabicError(error);
  }

  const pageCount = pdf.numPages;
  report({
    percent: 15,
    label: `تم فتح الملف — ${pageCount} صفحة. نبدأ استخراج النص…`,
    phase: "extracting",
    pageCount,
  });

  const pages: ExtractedPage[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = itemsToText(content.items as PdfTextItemLike[]);
      pages.push({ pageNumber, text });

      const percent = 15 + Math.round((pageNumber / pageCount) * 80);
      report({
        percent,
        label: `نستخرج نص الصفحة ${pageNumber} من ${pageCount}…`,
        phase: "extracting",
        currentPage: pageNumber,
        pageCount,
      });

      page.cleanup();
    }
  } catch (error) {
    throw toArabicError(error);
  } finally {
    try {
      await pdf.destroy();
    } catch {
      // The document is being discarded anyway.
    }
  }

  report({ percent: 98, label: "نجهّز الصفحات ونتحقق من جودة النص…", phase: "finishing" });

  const fullText = pages.map((page) => page.text).join("\n");
  const totalMeaningful = meaningfulLength(fullText);

  if (totalMeaningful < 80) {
    throw new PdfExtractionError(
      "هذا الملف يبدو صورة ممسوحة ضوئيًا وليس نصًا قابلًا للتحديد، لذلك لا يمكننا استخراج محتواه. استخدم أداة OCR مثل Adobe Scan أو Google Drive لتحويل الصفحات إلى PDF نصي، ثم ارفعه مرة أخرى.",
      "SCANNED",
    );
  }

  const emptyPages = pages.filter(
    (page) => meaningfulLength(page.text) < 20,
  ).length;
  const emptyRatio = emptyPages / pages.length;

  if (emptyRatio >= 0.65) {
    throw new PdfExtractionError(
      "معظم صفحات هذا الملف صور ممسوحة ضوئيًا ولا تحتوي نصًا قابلًا للاستخراج. حوّل الملف إلى PDF نصي باستخدام OCR ثم حاول مرة أخرى.",
      "SCANNED",
    );
  }

  const warning =
    emptyRatio >= 0.25
      ? `تنبيه: ${emptyPages} من ${pages.length} صفحات لا تحتوي نصًا واضحًا (قد تكون صورًا أو رسومًا). سيُبنى الشرح على الصفحات النصية فقط.`
      : undefined;

  report({ percent: 100, label: "تم استخراج المحاضرة بنجاح", phase: "finishing" });

  return { pages, pageCount, warning };
}
