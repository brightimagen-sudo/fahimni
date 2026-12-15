import { extractPdfText, itemsToText, PdfExtractionError } from "./pdf";
import { meaningfulLength } from "./text";
import type { ExtractedPage } from "./types";

/**
 * استخراج النص من أي ملف: PDF (نصي أو ممسوح ضوئيًا)، صور، Word، PowerPoint، نص عادي.
 * كل شيء يعمل داخل المتصفح. الملفات الممسوحة والصور تمر عبر OCR (عربي + إنجليزي).
 */
export type FileKind = "pdf" | "image" | "docx" | "pptx" | "text";

export interface ExtractResult {
  pages: ExtractedPage[];
  pageCount: number;
  warning?: string;
}

export type ExtractProgress = (update: { percent: number; label: string }) => void;

export const ACCEPT_ATTR =
  ".pdf,.png,.jpg,.jpeg,.webp,.bmp,.docx,.pptx,.txt,.md,.csv,application/pdf,image/*";

export const SUPPORTED_LABEL = "PDF، صور، Word، PowerPoint، نص";

export function fileKind(file: { name: string; type?: string }): FileKind | null {
  const name = file.name.toLowerCase();
  const type = file.type ?? "";
  if (name.endsWith(".pdf") || type === "application/pdf") return "pdf";
  if (/\.(png|jpe?g|webp|bmp)$/.test(name) || /^image\/(png|jpeg|webp|bmp)$/.test(type)) return "image";
  if (name.endsWith(".docx")) return "docx";
  if (name.endsWith(".pptx")) return "pptx";
  if (/\.(txt|md|csv)$/.test(name) || type === "text/plain") return "text";
  return null;
}

const PAGE_CHARS = 2800;

function fail(message: string, code: "EMPTY_FILE" | "INVALID_FILE" | "UNKNOWN" = "UNKNOWN"): never {
  throw new PdfExtractionError(message, code);
}

function aborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("aborted", "AbortError");
}

/** يقسّم نصًا طويلًا إلى «صفحات» عند حدود الفقرات. */
export function splitIntoPages(text: string): ExtractedPage[] {
  const paragraphs = text.replace(/\r/g, "").split(/\n{2,}|\n/).map((p) => p.trim()).filter(Boolean);
  const pages: ExtractedPage[] = [];
  let current = "";
  const flush = () => {
    if (current.trim()) pages.push({ pageNumber: pages.length + 1, text: current.trim() });
    current = "";
  };
  for (const paragraph of paragraphs) {
    if (current && current.length + paragraph.length > PAGE_CHARS) flush();
    current += (current ? "\n" : "") + paragraph;
    while (current.length > PAGE_CHARS * 1.5) {
      pages.push({ pageNumber: pages.length + 1, text: current.slice(0, PAGE_CHARS) });
      current = current.slice(PAGE_CHARS);
    }
  }
  flush();
  return pages;
}

/* ------------------------------- OCR ------------------------------- */

type OcrWorker = {
  recognize: (image: HTMLCanvasElement) => Promise<{ data: { text: string } }>;
  terminate: () => Promise<unknown>;
};

async function createOcr(onStatus?: (label: string) => void): Promise<OcrWorker> {
  const { createWorker } = await import("tesseract.js");
  onStatus?.("نحمّل محرك التعرف على النص (أول مرة فقط)…");
  try {
    return (await createWorker(["ara", "eng"])) as unknown as OcrWorker;
  } catch {
    fail("تعذّر تحميل محرك التعرف على النص. تأكد من الاتصال بالإنترنت وأعد المحاولة.");
  }
}

function cleanOcr(text: string): string {
  return text.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

async function loadImage(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("image"));
      element.src = url;
    });
    const scale = Math.min(1, 2600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = canvasOf(image.naturalWidth * scale, image.naturalHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) fail("تعذّر معالجة الصورة في هذا المتصفح.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } catch (error) {
    if (error instanceof PdfExtractionError) throw error;
    return fail("تعذّر فتح الصورة. تأكد أنها غير تالفة.", "INVALID_FILE");
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function extractImage(file: File, report: ExtractProgress, signal?: AbortSignal): Promise<ExtractResult> {
  report({ percent: 5, label: "نفتح الصورة…" });
  const canvas = await loadImage(file);
  const worker = await createOcr((label) => report({ percent: 10, label }));
  try {
    aborted(signal);
    report({ percent: 40, label: "نقرأ النص من الصورة…" });
    const { data } = await worker.recognize(canvas);
    const text = cleanOcr(data.text);
    if (meaningfulLength(text) < 20) fail("لم نجد نصًا واضحًا في هذه الصورة. جرّب صورة أوضح وأعلى دقة.");
    report({ percent: 100, label: "تم استخراج النص من الصورة" });
    return { pages: [{ pageNumber: 1, text }], pageCount: 1, warning: "النص مستخرج بالتعرف الضوئي (OCR) وقد يحتوي أخطاء بسيطة." };
  } finally {
    void worker.terminate();
  }
}

async function extractScannedPdf(file: File, report: ExtractProgress, signal?: AbortSignal): Promise<ExtractResult> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
  }).promise;

  const total = pdf.numPages;
  const worker = await createOcr((label) => report({ percent: 5, label }));
  const pages: ExtractedPage[] = [];
  let ocrCount = 0;
  try {
    for (let n = 1; n <= total; n += 1) {
      aborted(signal);
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      let text = itemsToText(content.items as never[]);
      if (meaningfulLength(text) < 20) {
        const viewport = page.getViewport({ scale: 2 });
        const canvas = canvasOf(viewport.width, viewport.height);
        const context = canvas.getContext("2d");
        if (context) {
          context.fillStyle = "#fff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: context, viewport }).promise;
          report({
            percent: 8 + Math.round(((n - 1) / total) * 90),
            label: `نقرأ الصفحة ${n} من ${total} بالتعرف الضوئي (قد يستغرق دقائق)…`,
          });
          const result = await worker.recognize(canvas);
          text = cleanOcr(result.data.text);
          ocrCount += 1;
        }
        canvas.width = 1;
      }
      pages.push({ pageNumber: n, text });
      page.cleanup();
    }
  } finally {
    void worker.terminate();
    void pdf.destroy();
  }

  if (meaningfulLength(pages.map((p) => p.text).join("\n")) < 60) {
    fail("لم نستطع قراءة نص واضح من هذا الملف الممسوح. جرّب نسخة أوضح.");
  }
  report({ percent: 100, label: "تم استخراج المحاضرة" });
  return {
    pages,
    pageCount: total,
    warning: `قرأنا ${ocrCount} صفحة بالتعرف الضوئي (OCR)، فقد تظهر أخطاء بسيطة في الكلمات. راجع المحاضرة الأصلية عند الشك.`,
  };
}

/* ----------------------------- Office / نص ----------------------------- */

async function extractDocx(file: File, report: ExtractProgress): Promise<ExtractResult> {
  report({ percent: 10, label: "نقرأ ملف Word…" });
  try {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return finishText(value, report);
  } catch (error) {
    if (error instanceof PdfExtractionError) throw error;
    return fail("تعذّر قراءة ملف Word. تأكد أنه بصيغة docx وغير محمي بكلمة مرور.", "INVALID_FILE");
  }
}

async function extractPptx(file: File, report: ExtractProgress): Promise<ExtractResult> {
  report({ percent: 10, label: "نقرأ شرائح PowerPoint…" });
  try {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const slides = Object.keys(zip.files)
      .map((name) => ({ name, n: Number(name.match(/^ppt\/slides\/slide(\d+)\.xml$/)?.[1]) }))
      .filter((entry) => Number.isFinite(entry.n))
      .sort((a, b) => a.n - b.n);
    if (slides.length === 0) fail("لم نجد شرائح داخل الملف.", "INVALID_FILE");
    const pages: ExtractedPage[] = [];
    for (const [index, slide] of slides.entries()) {
      const xml = await zip.files[slide.name].async("string");
      const parts = [...xml.matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)].map((m) =>
        m[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"),
      );
      pages.push({ pageNumber: index + 1, text: parts.join("\n").trim() });
      report({ percent: 10 + Math.round(((index + 1) / slides.length) * 85), label: `نقرأ الشريحة ${index + 1} من ${slides.length}…` });
    }
    if (meaningfulLength(pages.map((p) => p.text).join("\n")) < 40) fail("الشرائح لا تحتوي نصًا كافيًا (قد تكون صورًا فقط).");
    report({ percent: 100, label: "تم استخراج الشرائح" });
    return { pages, pageCount: pages.length, warning: "الصور داخل الشرائح لا تُقرأ؛ الشرح مبني على النصوص فقط." };
  } catch (error) {
    if (error instanceof PdfExtractionError) throw error;
    return fail("تعذّر قراءة ملف PowerPoint. تأكد أنه بصيغة pptx.", "INVALID_FILE");
  }
}

function finishText(raw: string, report: ExtractProgress): ExtractResult {
  const pages = splitIntoPages(raw);
  if (meaningfulLength(raw) < 40) fail("الملف لا يحتوي نصًا كافيًا.");
  report({ percent: 100, label: "تم استخراج النص" });
  return { pages, pageCount: pages.length };
}

/* ------------------------------ الواجهة ------------------------------ */

export async function extractAnyFile(
  file: File,
  onProgress?: ExtractProgress,
  signal?: AbortSignal,
): Promise<ExtractResult> {
  const report: ExtractProgress = (update) => onProgress?.(update);
  if (!file || file.size === 0) fail("الملف فارغ أو تعذّرت قراءته.", "EMPTY_FILE");
  const kind = fileKind(file);
  if (!kind) fail(`صيغة الملف غير مدعومة. الصيغ المدعومة: ${SUPPORTED_LABEL}.`, "INVALID_FILE");

  switch (kind) {
    case "pdf":
      try {
        return await extractPdfText(file, (p) => report({ percent: p.percent, label: p.label }));
      } catch (error) {
        if (error instanceof PdfExtractionError && error.code === "SCANNED") {
          report({ percent: 3, label: "الملف ممسوح ضوئيًا، سنقرأه بالتعرف الضوئي (OCR)…" });
          return extractScannedPdf(file, report, signal);
        }
        throw error;
      }
    case "image":
      return extractImage(file, report, signal);
    case "docx":
      return extractDocx(file, report);
    case "pptx":
      return extractPptx(file, report);
    default:
      report({ percent: 20, label: "نقرأ الملف…" });
      return finishText(await file.text(), report);
  }
}
