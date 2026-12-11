import { clsx, type ClassValue } from "clsx";
import type { StudySession } from "./types";
import { getStudyMode } from "./modes";
import { normalizeMath } from "./latex";

export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatPageRange(from: number, to: number): string {
  if (from === to) return `صفحة ${from}`;
  return `الصفحات ${from}–${to}`;
}

export function formatArabicDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("ar-EG", {
      dateStyle: "long",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    window.isSecureContext
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to the legacy approach below.
    }
  }

  if (typeof document === "undefined") return false;

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const succeeded = document.execCommand("copy");
    document.body.removeChild(textarea);
    return succeeded;
  } catch {
    return false;
  }
}

export function downloadTextFile(fileName: string, content: string, mime = "text/markdown;charset=utf-8"): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function buildNotesMarkdown(session: StudySession): string {
  const mode = getStudyMode(session.mode);
  const header = [
    `# ${session.fileName.replace(/\.pdf$/i, "")}`,
    "",
    `> **وضع الدراسة:** ${mode.label}  `,
    `> **الصفحات:** ${session.selectedFrom}–${session.selectedTo} من ${session.pageCount}  `,
    `> **المصدر:** ${session.fileName}  `,
    `> **تم الإنشاء:** ${formatArabicDate(session.generatedAt)}`,
    "",
    "---",
    "",
  ].join("\n");

  const footer = [
    "",
    "---",
    "",
    "_تم إنشاء هذه الملاحظات بواسطة فَهِّمني. راجع دائمًا المادة الأصلية قبل الامتحان._",
  ].join("\n");

  return `${header}${normalizeMath(session.explanation)}${footer}`;
}

export function safeFileName(fileName: string): string {
  return fileName.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, "-");
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
