/**
 * مكتبة المواد: كتب جاهزة (شرح + ترجمة + مصطلحات + اختبار) تُضاف إلى الموقع كملفات JSON ثابتة
 * داخل public/library. كل كتاب ملف واحد، وفهرس الرف يُبنى منها تلقائيًا (scripts/build-library-index.mjs).
 */

export type BookIcon =
  | "gear"
  | "clutch"
  | "brake"
  | "engine"
  | "wheel"
  | "bolt"
  | "flask"
  | "calc"
  | "book"
  | "code"
  | "leaf"
  | "heart"
  | "atom"
  | "chart"
  | "globe"
  | "pencil"
  | "cpu"
  | "wrench"
  | "drop"
  | "scale";

export const BOOK_ICONS: BookIcon[] = [
  "gear", "clutch", "brake", "engine", "wheel", "bolt", "flask", "calc", "book", "code",
  "leaf", "heart", "atom", "chart", "globe", "pencil", "cpu", "wrench", "drop", "scale",
];

export type BookSourceLang = "ar" | "en" | "mixed" | "other";

export interface BookMeta {
  /** معرّف قصير بالإنجليزية يُستخدم في الرابط واسم الملف: clutch, thermo-1 … */
  id: string;
  title: string;
  titleEn?: string;
  /** اسم المادة كما يظهر على الغلاف والرف. */
  subject: string;
  /** يطابق id أحد الرفوف في public/library/categories.json */
  categoryId: string;
  /** شرح المادة: ما هي وماذا تغطي (٢–٤ جمل). */
  description: string;
  /** «ماذا ستتعلم» — نقاط قصيرة. */
  outcomes: string[];
  tags: string[];
  level?: string;
  instructor?: string;
  semester?: string;
  /** لون الكتاب (hex). */
  color: string;
  icon: BookIcon;
  /** ISO — يحدد ترتيب «الأحدث». */
  addedAt: string;
  /** كتاب تجريبي يظهر عليه وسم «نموذج». */
  sample?: boolean;
  /** مخفي من الرف والبحث (يُدار من لوحة الأدمن) — يبقى الملف في المستودع. */
  hidden?: boolean;
  sourceLang: BookSourceLang;
  /** أسئلة مقترحة للشات تحت الكتاب. */
  suggestedQuestions: string[];
}

export interface BookStats {
  pageCount: number;
  explainedCount: number;
  glossaryCount: number;
  quizCount: number;
  translationLangs: string[];
  readingMinutes: number;
}

export interface CatalogBook extends BookMeta {
  stats: BookStats;
  /** مسار الملف الكامل نسبةً إلى /library/ */
  file: string;
}

export interface ShelfCategory {
  id: string;
  title: string;
  subtitle?: string;
  order?: number;
}

export interface ShelfCatalog {
  version: 1;
  generatedAt: string;
  categories: ShelfCategory[];
  books: CatalogBook[];
}

export interface BookPage {
  pageNumber: number;
  /** النص الأصلي المستخرج من PDF. */
  text: string;
}

export interface BookExplanation {
  pageNumber: number;
  title: string;
  /** Markdown بنفس صيغة بطاقات الشرح (### الخلاصة / ### الشرح / ### المصطلحات …). */
  content: string;
}

export interface BookTranslationPage {
  pageNumber: number;
  content: string;
}

export interface BookGlossaryEntry {
  /** المصطلح بلغته الأصلية (غالبًا الإنجليزية). */
  term: string;
  arabic?: string;
  meaning: string;
  page: number;
}

export interface BookQuizQuestion {
  type: "mcq" | "tf" | "short";
  question: string;
  /** mcq فقط: الخيارات بالترتيب المعروض. */
  options?: string[];
  /** mcq: فهرس الخيار الصحيح. tf: 0 = صح، 1 = خطأ. */
  answerIndex?: number;
  /** short: الإجابة النموذجية. (يُستنتج للأنواع الأخرى من الخيارات). */
  answer?: string;
  explanation?: string;
  page: number;
}

export interface BookFile {
  schema: 1;
  meta: BookMeta;
  /** نبذة قصيرة تُستخدم كسياق للشات وإعادة الشرح. */
  overview: string;
  /** ملخص سريع (Markdown) للمراجعة. */
  summary: string;
  keyPoints: string[];
  pages: BookPage[];
  explanations: BookExplanation[];
  /** مفتاحها رمز اللغة: ar / en / fr … */
  translations?: Record<string, BookTranslationPage[]>;
  glossary?: BookGlossaryEntry[];
  quiz?: BookQuizQuestion[];
}

/** سجل بحث مضغوط لكل صفحة (يُبنى مع الفهرس). */
export interface SearchDoc {
  b: string;
  p: number;
  t: string;
  /** نص الشرح مجرّدًا من Markdown (مقتطع). */
  e: string;
  /** النص الأصلي (مقتطع). */
  o: string;
}

export interface SearchIndexFile {
  version: 1;
  docs: SearchDoc[];
}
