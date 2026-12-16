import type { ReasoningEffort } from "./userKey";

/** خيارات الموديل وقوة التفكير لمفتاح Experiential Labs. */
export const MODEL_PRESETS = [
  { id: "", label: "تلقائي (DeepSeek V4.1 Flash 1017)" },
  { id: "deepseek-v4.1-flash-1017", label: "DeepSeek V4.1 Flash 1017" },
  { id: "gpt-6-luna", label: "GPT-6 Luna" },
  { id: "clef", label: "Clef" },
] as const;

export const EFFORTS: Array<{ id: ReasoningEffort; label: string }> = [
  { id: "", label: "تلقائي" },
  { id: "low", label: "خفيف" },
  { id: "medium", label: "متوسط" },
  { id: "high", label: "قوي" },
];

export const CUSTOM_MODEL = "__custom__";

export function modelLabel(model: string): string {
  return MODEL_PRESETS.find((item) => item.id === model)?.label ?? model;
}

export function effortLabel(value: ReasoningEffort): string {
  return EFFORTS.find((item) => item.id === value)?.label ?? "تلقائي";
}

export function isPresetModel(model: string): boolean {
  return MODEL_PRESETS.some((item) => item.id === model);
}
