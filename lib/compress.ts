import { meaningfulLength } from "./text";
import { itemsToText } from "./pdf";

/**
 * الضغط الذكي قبل الرفع: يصغّر الصور وملفات PDF الممسوحة ضوئيًا،
 * ويعيد الملف الأصلي كما هو إذا لم يتحسن الحجم فعلًا (فلا نخسر جودة بلا فائدة).
 */
export interface CompressResult {
  file: File;
  before: number;
  after: number;
  changed: boolean;
}

type Report = (label: string) => void;

const MIN_SAVING = 0.9; // لا نستخدم النسخة المضغوطة إلا إذا كانت أصغر من 90% من الأصل
const MAX_RASTER_PAGES = 150;

function canvasOf(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("blob"))), "image/jpeg", quality),
  );
}

async function compressImage(file: File): Promise<File | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("image"));
      el.src = url;
    });
    const scale = Math.min(1, 2000 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = canvasOf(image.naturalWidth * scale, image.naturalHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await toBlob(canvas, 0.78);
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function compressPdf(file: File, report: Report): Promise<File | null> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  try {
    // هل الملف ممسوح ضوئيًا؟ نعاين بضع صفحات
    let sampleText = "";
    const sample = Math.min(3, pdf.numPages);
    for (let n = 1; n <= sample; n += 1) {
      const page = await pdf.getPage(n);
      sampleText += itemsToText((await page.getTextContent()).items as never[]);
    }
    const scanned = meaningfulLength(sampleText) < 40 * sample;
    const { PDFDocument } = await import("pdf-lib");

    if (!scanned || pdf.numPages > MAX_RASTER_PAGES) {
      // PDF نصي: إعادة حفظ مضغوطة بدون المساس بالنص
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const out = await doc.save({ useObjectStreams: true });
      return new File([out as BlobPart], file.name, { type: "application/pdf" });
    }

    const output = await PDFDocument.create();
    for (let n = 1; n <= pdf.numPages; n += 1) {
      report(`نضغط الصفحة ${n} من ${pdf.numPages}…`);
      const page = await pdf.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(1.5, 1500 / Math.max(base.width, base.height) * 1.0);
      const viewport = page.getViewport({ scale });
      const canvas = canvasOf(viewport.width, viewport.height);
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: context, viewport }).promise;
      const jpeg = new Uint8Array(await (await toBlob(canvas, 0.6)).arrayBuffer());
      const image = await output.embedJpg(jpeg);
      const target = output.addPage([base.width, base.height]);
      target.drawImage(image, { x: 0, y: 0, width: base.width, height: base.height });
      canvas.width = 1;
      page.cleanup();
    }
    const out = await output.save({ useObjectStreams: true });
    return new File([out as BlobPart], file.name, { type: "application/pdf" });
  } finally {
    void pdf.destroy();
  }
}

export async function compressForUpload(file: File, onStatus?: Report): Promise<CompressResult> {
  const original: CompressResult = { file, before: file.size, after: file.size, changed: false };
  const name = file.name.toLowerCase();
  const report: Report = (label) => onStatus?.(label);
  try {
    let candidate: File | null = null;
    if (/\.(png|jpe?g|webp|bmp)$/.test(name) || file.type.startsWith("image/")) {
      report("نضغط الصورة…");
      candidate = await compressImage(file);
    } else if (name.endsWith(".pdf") || file.type === "application/pdf") {
      report("نحلّل الملف لنختار أنسب ضغط…");
      candidate = await compressPdf(file, report);
    }
    if (candidate && candidate.size < file.size * MIN_SAVING) {
      return { file: candidate, before: file.size, after: candidate.size, changed: true };
    }
  } catch (error) {
    console.warn("[fahimni][compress]", error);
  }
  return original;
}
