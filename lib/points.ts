/** نظام «نقاط فَهِّمني» — السياسة والأسماء المشتركة بين الواجهة والخادم. */

export const POINTS_POLICY = {
  /** نقاط لكل ملف مؤهّل. */
  perFile: 5,
  /** أقل مدة دراسة فعّالة (بالثواني) قبل السماح بالمطالبة. */
  minStudySeconds: 15 * 60,
  /** الحد اليومي للنقاط المكتسبة (ملفان = 10 نقاط). */
  dailyCap: 10,
  /** نسبة النجاح الدنيا في الاختبار. */
  quizPassPercent: 60,
  /** أقل عدد أسئلة يُقبل للاختبار. */
  minExamQuestions: 5,
  /** كل كم ثانية يرسل المتصفح نبضة أثناء الدراسة. */
  heartbeatSeconds: 20,
  /** أقصى فرق يُحتسب بين نبضتين (حتى لا يُحسب وقت الغياب). */
  heartbeatMaxGapSeconds: 45,

  /** استبدال 50 نقطة: خدمتان مجانًا لمدة 7 أيام. */
  servicesCost: 50,
  servicesCount: 2,
  servicesDays: 7,
  /** استبدال 200 نقطة: كود خصم 50% على الاشتراك الشهري، صالح 30 يومًا. */
  discountCost: 200,
  discountPercent: 50,
  discountCodeDays: 30,
  /** استبدال 500 نقطة: شهر اشتراك كامل مجانًا (30 يومًا). */
  freeMonthCost: 500,
  freeMonthDays: 30,
  /** حد عادل لطلبات الذكاء الاصطناعي اليومية أثناء استخدام باقة الخدمتين. */
  passAiDailyLimit: 40,
} as const;

export const POINT_SERVICE_IDS = ["explain", "summary", "translation", "exam", "chat"] as const;
export type PointServiceId = (typeof POINT_SERVICE_IDS)[number];

export interface PointServiceMeta {
  id: PointServiceId;
  label: string;
  shortLabel: string;
  description: string;
}

export const POINT_SERVICES: PointServiceMeta[] = [
  {
    id: "explain",
    label: "الشرح المبسّط + بطاقات المراجعة",
    shortLabel: "الشرح والبطاقات",
    description: "شرح عربي مبسّط لكل صفحة، ومنه بطاقات المراجعة.",
  },
  {
    id: "summary",
    label: "الملخّص الامتحاني",
    shortLabel: "ملخّص امتحاني",
    description: "ملخّص مركّز عالي الكثافة للمراجعة قبل الامتحان.",
  },
  {
    id: "translation",
    label: "الترجمة والمصطلحات",
    shortLabel: "الترجمة",
    description: "ترجمة الصفحات مع الحفاظ على المصطلحات العلمية.",
  },
  {
    id: "exam",
    label: "الاختبار التفاعلي",
    shortLabel: "اختبار",
    description: "أسئلة اختيار من متعدد وصح/خطأ وإجابات قصيرة مع التصحيح.",
  },
  {
    id: "chat",
    label: "اسأل محاضرتك",
    shortLabel: "اسأل محاضرتك",
    description: "محادثة تجيب من نص محاضرتك أنت.",
  },
];

export function isPointService(value: unknown): value is PointServiceId {
  return typeof value === "string" && (POINT_SERVICE_IDS as readonly string[]).includes(value);
}

export function pointServiceLabel(id: string): string {
  return POINT_SERVICES.find((service) => service.id === id)?.shortLabel ?? id;
}

export function normalizePointServices(values: unknown): PointServiceId[] {
  if (!Array.isArray(values)) return [];
  const unique = Array.from(new Set(values.filter(isPointService)));
  return unique.sort((a, b) => POINT_SERVICE_IDS.indexOf(a) - POINT_SERVICE_IDS.indexOf(b));
}

export type PointReward = "services2" | "discount50" | "month_free";

export interface PointsFileEntry {
  fileHash: string;
  fileName: string;
  points: number;
  earnedAt: string;
  quizCorrect: number;
  quizTotal: number;
}

export interface PointsRedemptionEntry {
  id: string;
  reward: PointReward;
  cost: number;
  services: PointServiceId[] | null;
  code: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface PointsSummary {
  ok: true;
  balance: number;
  lifetimeEarned: number;
  earnedToday: number;
  dailyCap: number;
  files: PointsFileEntry[];
  redemptions: PointsRedemptionEntry[];
  activePass: { services: PointServiceId[]; expiresAt: string } | null;
}
