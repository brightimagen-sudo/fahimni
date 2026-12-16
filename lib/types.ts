export type StudyMode = "simple" | "exam" | "translation";

export type TextLanguage = "ar" | "en" | "mixed" | "other";

export interface ExtractedPage {
  pageNumber: number;
  text: string;
}

export interface StudyDocument {
  fileName: string;
  fileSize: number;
  pageCount: number;
  pages: ExtractedPage[];
  selectedFrom: number;
  selectedTo: number;
  mode: StudyMode;
  language: TextLanguage;
}

export type PageStatus = "pending" | "loading" | "done" | "empty" | "failed";

/** Explanation of exactly one PDF page — one card per page, same order and count. */
export interface PageExplanation {
  pageNumber: number;
  status: PageStatus;
  title: string;
  /** Markdown body of the card (sections use ### headings). */
  content: string;
  error?: string;
}

export interface StudySession extends StudyDocument {
  /** Joined Markdown of all page cards (used by copy / download / chat). */
  explanation: string;
  generatedAt: string;
  truncated: boolean;
  pageExplanations: PageExplanation[];
  /** بصمة SHA-256 لبايتات الملف الأصلي — لنظام «نقاط فَهِّمني» (اختيارية للمحاضرات القديمة). */
  fileHash?: string;
  /** بصمة SHA-256 لنص كل الصفحات بعد التطبيع — تمنع إعادة استخدام نفس المحتوى باسم جديد. */
  textHash?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

export type AiProviderId = "gemini" | "openai" | "experiential";

export interface ProviderStatus {
  configured: boolean;
  provider: AiProviderId;
  model: string;
}

export type ExplainTask = "overview" | "page" | "translate" | "exam" | "quiz";

export type ExamQuestionType = "mcq" | "tf" | "short";
export type ExamDifficulty = "easy" | "medium" | "hard" | "mixed";

export interface ExamConfig {
  count: number;
  difficulty: ExamDifficulty;
  types: ExamQuestionType[];
  from: number;
  to: number;
}

export interface ExamQuestion {
  id: string;
  type: ExamQuestionType;
  question: string;
  /** mcq: 4 shuffled options · tf: ["صح","خطأ"] · short: [] */
  options: string[];
  /** Index of the correct option (mcq/tf), -1 for short answers. */
  answerIndex: number;
  answer: string;
  explanation: string;
  /** Source page the question was written from. */
  page: number;
}

export interface ExplainSuccessResponse {
  text: string;
  meta: { provider: AiProviderId; model: string };
}

export interface ApiErrorResponse {
  error: string;
  code?: string;
}

export interface ChatRequestBody {
  question: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  explanation: string;
  documentText: string;
  fileName: string;
  mode: StudyMode;
  /** سياق إضافي من المكتبة (اسم المادة، تعليمات الاستشهاد). */
  extraContext?: string;
}

export interface ChatSuccessResponse {
  answer: string;
}
