/** يحوّل Markdown الشرح إلى نص عادي صالح للقراءة بصوت عالٍ. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$[\s\S]*?\$\$/g, " معادلة. ")
    .replace(/\$[^$\n]+\$/g, " ")
    .replace(/^\s*>\s*💡?\s*/gm, "")
    .replace(/^\s*#{1,6}\s*/gm, "")
    .replace(/\|/g, " ")
    .replace(/^[\s:|-]+$/gm, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`~]/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\p{Extended_Pictographic}/gu, " ")
    .replace(/\n{2,}/g, ". ")
    .replace(/\s+/g, " ")
    .trim();
}

export function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
}

export function hasVoice(lang: string): boolean {
  if (!speechSupported()) return false;
  return window.speechSynthesis.getVoices().some((voice) => voice.lang.toLowerCase().startsWith(lang));
}

/** يقرأ النص ويعيد دالة إيقاف. اللغة العربية افتراضيًا. */
export function speak(text: string, options: { lang?: string; rate?: number; onEnd?: () => void } = {}): () => void {
  if (!speechSupported()) {
    options.onEnd?.();
    return () => undefined;
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  const lang = options.lang ?? "ar-SA";
  const chunks = text.match(/[^.!؟?\n]{1,220}(?:[.!؟?]|$)/g) ?? [text];
  const voices = synth.getVoices();
  const voice = voices.find((item) => item.lang.toLowerCase() === lang.toLowerCase()) ?? voices.find((item) => item.lang.toLowerCase().startsWith(lang.slice(0, 2)));

  let stopped = false;
  chunks.forEach((chunk, index) => {
    const utterance = new SpeechSynthesisUtterance(chunk.trim());
    utterance.lang = lang;
    utterance.rate = options.rate ?? 0.95;
    if (voice) utterance.voice = voice;
    if (index === chunks.length - 1) utterance.onend = () => !stopped && options.onEnd?.();
    utterance.onerror = () => !stopped && options.onEnd?.();
    synth.speak(utterance);
  });

  return () => {
    stopped = true;
    synth.cancel();
  };
}
