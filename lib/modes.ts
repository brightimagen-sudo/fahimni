import type { StudyMode } from "./types";

export interface StudyModeMeta {
  id: StudyMode;
  label: string;
  shortLabel: string;
  description: string;
  detail: string;
  accent: "emerald" | "gold" | "sky";
}

export const STUDY_MODES: StudyModeMeta[] = [
  {
    id: "simple",
    label: "شرح مبسط",
    shortLabel: "شرح مبسط",
    description: "كأن صديقًا ذكيًا يشرح لك الملف على القهوة",
    detail: "أمثلة يومية، لغة سهلة، وتسلسل خطوة بخطوة دون إخلال بالدقة العلمية.",
    accent: "emerald",
  },
  {
    id: "exam",
    label: "ملخص للمراجعة قبل الامتحان",
    shortLabel: "ملخص امتحان",
    description: "أهم النقاط والتعريفات وأفكار الأسئلة المحتملة",
    detail: "مراجعة مركزة عالية الكثافة، مقارنات، أسباب ونتائج، ونقاط امتحانية.",
    accent: "gold",
  },
];

const TRANSLATION_MODE: StudyModeMeta = {
  id: "translation",
  label: "ترجمة مع المصطلحات",
  shortLabel: "ترجمة ومصطلحات",
  description: "ترجمة دقيقة تحافظ على المصطلحات الإنجليزية",
  detail: "نقل أمين للمعنى مع إبقاء كل مصطلح تقني بين قوسين.",
  accent: "sky",
};

export function getStudyMode(mode: StudyMode): StudyModeMeta {
  if (mode === "translation") return TRANSLATION_MODE;
  return STUDY_MODES.find((item) => item.id === mode) ?? STUDY_MODES[0];
}

export const CHAT_SUGGESTIONS = [
  "اشرح لي النقطة الثانية بمثال أسهل",
  "أعطني جدول مقارنة سريعًا بين أهم فكرتين",
  "ما أهم نقطة قد تأتي في الامتحان؟",
  "عرّفني بالمصطلحات الإنجليزية في المحاضرة",
];

export const GENERATION_STEPS = [
  "نقرأ أفكار المحاضرة ونحدّد المفاهيم الأساسية",
  "نبسّط الشرح ونربطه بأمثلة من الحياة اليومية",
  "نجهّز جدول المصطلحات وأسئلة الامتحان",
  "نلمّع اللمسات الأخيرة على ملاحظاتك",
];
