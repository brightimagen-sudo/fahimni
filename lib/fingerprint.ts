import type { ExtractedPage } from "./types";

/**
 * بصمتان للملف المرفوع (تُحسبان في المتصفح):
 *  - fileHash: SHA-256 لبايتات الملف الأصلي (نفس الملف ولو تغيّر اسمه).
 *  - textHash: SHA-256 لنص كل الصفحات بعد توحيد الفراغات وحالة الأحرف (نفس المحتوى ولو أُعيد حفظ الملف).
 * تُستخدمان فقط لربط النقاط بالملف ومنع احتسابه أكثر من مرة.
 */

async function sha256Hex(data: BufferSource | string): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) throw new Error("crypto-unavailable");
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export interface FileFingerprint {
  fileHash: string;
  textHash: string;
}

export async function fingerprintExtractedFile(file: File, pages: ExtractedPage[]): Promise<FileFingerprint | null> {
  try {
    const bytes = await file.arrayBuffer();
    const fileHash = await sha256Hex(bytes);
    const normalized = pages
      .map((page) => page.text.normalize("NFKC"))
      .join("\n")
      .replace(/\u0000/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
    const textHash = await sha256Hex(`${pages.length}|${normalized}`);
    return fileHash.length === 64 && textHash.length === 64 ? { fileHash, textHash } : null;
  } catch {
    return null;
  }
}
