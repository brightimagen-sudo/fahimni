"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, Loader2, Printer, RotateCcw, X } from "lucide-react";
import { MarkdownContent } from "./MarkdownContent";
import { AccessBlockedNotice } from "@/components/ui/AccessBlockedNotice";
import { ExplainRequestError, isAccessBlockCode, requestExplain } from "@/lib/explainClient";
import { chunkText, mergeExam, parseExamResponse, planExamChunks } from "@/lib/exam";
import type {
  ExamConfig,
  ExamDifficulty,
  ExamQuestion,
  ExamQuestionType,
  StudySession,
} from "@/lib/types";
import { buttonStyles } from "@/lib/ui";
import { cn } from "@/lib/utils";

const COUNTS = [5, 10, 15, 20];
const DIFFICULTIES: Array<{ id: ExamDifficulty; label: string }> = [
  { id: "easy", label: "سهل" },
  { id: "medium", label: "متوسط" },
  { id: "hard", label: "صعب" },
  { id: "mixed", label: "متدرج" },
];
const TYPES: Array<{ id: ExamQuestionType; label: string }> = [
  { id: "mcq", label: "اختيار من متعدد" },
  { id: "tf", label: "صح / خطأ" },
  { id: "short", label: "إجابة قصيرة" },
];
const LETTERS = ["أ", "ب", "ج", "د"];
const MAX_ATTEMPTS = 3;
const CONCURRENCY = 3;

type Status = "idle" | "generating" | "ready";

interface ExamViewProps {
  session: StudySession;
  printSignal: number;
  /** Re-explain these pages more simply (called from the weak-spots notice). */
  onReviewPages?: (pages: number[]) => void;
  /** Ready-made questions bundled with a library book. */
  preset?: ExamQuestion[];
  /** Called once every question has been answered. */
  onFinish?: (result: { correct: number; total: number }) => void;
}

export function ExamView({ session, onReviewPages, preset, onFinish }: ExamViewProps) {
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState<ExamDifficulty>("mixed");
  const [types, setTypes] = useState<ExamQuestionType[]>(["mcq", "tf", "short"]);
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  /** mcq/tf: chosen option index. short: 1 = marked correct, 0 = marked wrong */
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const abortRef = useRef<AbortController | null>(null);

  const toggleType = (type: ExamQuestionType) =>
    setTypes((current) =>
      current.includes(type) ? (current.length > 1 ? current.filter((t) => t !== type) : current) : [...current, type],
    );

  const generate = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const { signal } = controller;

    const config: ExamConfig = {
      count,
      difficulty,
      types,
      from: session.selectedFrom,
      to: session.selectedTo,
    };
    const chunks = planExamChunks(session.pages, config);

    setError(null);
    setErrorCode(null);
    setWarning(null);
    setQuestions([]);
    setAnswers({});
    setRevealed({});

    if (chunks.length === 0) {
      setError("لا يوجد نص كافٍ في الصفحات المختارة لبناء أسئلة. اختر محاضرة أو نطاقًا فيه نص.");
      return;
    }

    setStatus("generating");
    setProgress({ done: 0, total: chunks.length });

    const groups: ExamQuestion[][] = new Array(chunks.length).fill(null).map(() => []);
    const queue = chunks.map((chunk, index) => ({ chunk, index }));
    let failed = 0;
    let fatal: string | null = null;
    let fatalCode: string | null = null;

    const worker = async () => {
      while (!signal.aborted && !fatal) {
        const next = queue.shift();
        if (!next) return;
        const { chunk, index } = next;
        let parsed: ExamQuestion[] = [];

        for (let attempt = 0; attempt < MAX_ATTEMPTS && parsed.length === 0; attempt += 1) {
          if (signal.aborted) return;
          try {
            const raw = await requestExplain(
              "exam",
              {
                fileName: session.fileName,
                count: chunk.count,
                types,
                difficulty,
                pagesText: chunkText(chunk),
                firstPage: chunk.firstPage,
                lastPage: chunk.lastPage,
              },
              signal,
            );
            parsed = parseExamResponse(raw, types, { first: chunk.firstPage, last: chunk.lastPage });
          } catch (caught) {
            if (signal.aborted || (caught instanceof DOMException && caught.name === "AbortError")) return;
            if (caught instanceof ExplainRequestError && caught.fatal) {
              fatal = caught.message;
              fatalCode = caught.code;
              return;
            }
            const retryable = caught instanceof ExplainRequestError ? caught.retryable : true;
            if (!retryable) break;
            await new Promise((resolve) => window.setTimeout(resolve, 1800 * (attempt + 1)));
          }
        }

        if (parsed.length === 0) failed += 1;
        groups[index] = parsed;
        setProgress((current) => ({ ...current, done: current.done + 1 }));
      }
    };

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, chunks.length) }, worker));
    if (signal.aborted) return;

    if (fatal) {
      setError(fatal);
      setErrorCode(fatalCode);
      setStatus("idle");
      return;
    }

    const merged = mergeExam(groups, count);
    if (merged.length === 0) {
      setError("لم يستطع النموذج بناء أسئلة صالحة من هذه الصفحات. أعد المحاولة، أو جرّب نطاقًا أصغر أو موديلًا آخر.");
      setStatus("idle");
      return;
    }

    if (failed > 0 || merged.length < count) {
      setWarning(
        `أُنشئ ${merged.length} من ${count} سؤال${failed > 0 ? `، وتعذّر جزء من الصفحات` : ""}. اضغط «أسئلة جديدة» للمحاولة مرة أخرى.`,
      );
    }
    setQuestions(merged);
    setStatus("ready");
  };

  const reset = () => {
    setAnswers({});
    setRevealed({});
  };

  const startPreset = () => {
    if (!preset?.length) return;
    abortRef.current?.abort();
    setError(null);
    setWarning(null);
    setAnswers({});
    setRevealed({});
    setQuestions(preset);
    setStatus("ready");
  };

  const score = useMemo(() => {
    let correct = 0;
    let answered = 0;
    for (const q of questions) {
      const given = answers[q.id];
      if (given === undefined) continue;
      answered += 1;
      if (q.type === "short" ? given === 1 : given === q.answerIndex) correct += 1;
    }
    return { correct, answered };
  }, [answers, questions]);

  const finishedRef = useRef(false);
  useEffect(() => {
    if (questions.length === 0 || score.answered < questions.length) {
      finishedRef.current = false;
      return;
    }
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish?.({ correct: score.correct, total: questions.length });
  }, [onFinish, questions.length, score.answered, score.correct]);

  const missedPages = useMemo(() => {
    const pages = new Set<number>();
    for (const q of questions) {
      const given = answers[q.id];
      if (given === undefined) continue;
      const right = q.type === "short" ? given === 1 : given === q.answerIndex;
      if (!right) pages.add(q.page);
    }
    return [...pages].sort((a, b) => a - b);
  }, [answers, questions]);

  return (
    <div className="print-area">
      {preset?.length ? (
        <section className="no-print sheet mb-3 p-5 sm:p-6" data-testid="preset-quiz">
          <h2 className="font-display text-[1.6rem] font-bold leading-snug text-slate-100">اختبر نفسك</h2>
          <p className="mt-1 max-w-xl text-[14px] leading-7 text-slate-500">
            {preset.length} سؤالًا جاهزًا من هذا الكتاب، مع تفسير كل إجابة ورقم صفحتها. لا يحتاج إلى مفتاح ذكاء اصطناعي.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={startPreset} className={buttonStyles("primary", "md")}>
              {questions.length > 0 && questions === preset ? "ابدأ من جديد" : "ابدأ الاختبار الجاهز"}
            </button>
          </div>
        </section>
      ) : null}

      <section className="no-print sheet p-5 sm:p-6">
        <h2 className="font-display text-[1.6rem] font-bold leading-snug text-slate-100">{preset?.length ? "أو ولّد أسئلة جديدة" : "امتحان من محاضرتك"}</h2>
        <p className="mt-1 max-w-xl text-[14px] leading-7 text-slate-500">
          تُبنى الأسئلة من نص الصفحات {session.selectedFrom}–{session.selectedTo} وتُوزَّع على المحاضرة كلها، ويُذكر
          رقم الصفحة بعد كل إجابة.
        </p>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <fieldset>
            <legend className="text-[14px] font-medium text-slate-300">عدد الأسئلة</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {COUNTS.map((value) => (
                <Chip key={value} active={count === value} onClick={() => setCount(value)}>
                  {value}
                </Chip>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-[14px] font-medium text-slate-300">الصعوبة</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {DIFFICULTIES.map((item) => (
                <Chip key={item.id} active={difficulty === item.id} onClick={() => setDifficulty(item.id)}>
                  {item.label}
                </Chip>
              ))}
            </div>
          </fieldset>

          <fieldset className="sm:col-span-2">
            <legend className="text-[14px] font-medium text-slate-300">أنواع الأسئلة</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {TYPES.map((item) => (
                <Chip key={item.id} active={types.includes(item.id)} onClick={() => toggleType(item.id)}>
                  {item.label}
                </Chip>
              ))}
            </div>
          </fieldset>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={generate}
            disabled={status === "generating"}
            className={buttonStyles("primary", "md")}
          >
            {status === "generating" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {status === "generating"
              ? `نكتب الأسئلة… ${progress.done} من ${progress.total}`
              : questions.length > 0
                ? "أسئلة جديدة"
                : "أنشئ الامتحان"}
          </button>
          {questions.length > 0 ? (
            <>
              <button type="button" onClick={reset} className={buttonStyles("secondary", "md")}>
                <RotateCcw className="h-4 w-4" />
                أعد المحاولة
              </button>
              <button type="button" onClick={() => window.print()} className={buttonStyles("secondary", "md")}>
                <Printer className="h-4 w-4" />
                اطبع مع مفتاح الإجابة
              </button>
            </>
          ) : null}
        </div>

        {error ? (
          isAccessBlockCode(errorCode) ? (
            <AccessBlockedNotice
              className="mt-4"
              title="توقف إنشاء الامتحان"
              message={error}
              code={errorCode}
              onRetry={() => void generate()}
            />
          ) : (
            <p className="mt-4 flex items-start gap-2 border-s-2 border-pen ps-3 text-[14px] leading-7 text-pen-dark" role="alert">
              <AlertTriangle className="mt-1.5 h-4 w-4 shrink-0" />
              {error}
            </p>
          )
        ) : null}
        {warning ? <p className="mt-4 text-[13px] leading-6 text-slate-500">{warning}</p> : null}
      </section>

      {questions.length > 0 ? (
        <>
          <div className="no-print sticky top-16 z-30 mt-3 flex items-center justify-between rounded-md border border-white/[0.15] bg-sheet px-4 py-2.5 text-[14px]">
            <span className="text-slate-300">
              أجبت عن {score.answered} من {questions.length}
            </span>
            <span className="font-medium text-slate-100">
              الصحيح: <span className="text-tick">{score.correct}</span>
              {score.answered > 0 ? ` (${Math.round((score.correct / score.answered) * 100)}%)` : ""}
            </span>
          </div>

          {missedPages.length > 0 && onReviewPages ? (
            <div className="no-print mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-pen/40 bg-[#FCE9E7] px-4 py-3 text-[14.5px] leading-7 text-slate-100">
              <span>أخطأت في أسئلة من الصفحات: {missedPages.join("، ")}.</span>
              <button type="button" onClick={() => onReviewPages(missedPages)} className={buttonStyles("secondary", "sm")}>
                أعد شرحها بشكل أبسط
              </button>
            </div>
          ) : null}

          <ol className="no-print mt-3 space-y-3">
            {questions.map((q, index) => (
              <QuestionCard
                key={q.id}
                q={q}
                number={index + 1}
                chosen={answers[q.id]}
                revealed={Boolean(revealed[q.id])}
                onChoose={(value) => setAnswers((current) => (q.id in current ? current : { ...current, [q.id]: value }))}
                onReveal={() => setRevealed((current) => ({ ...current, [q.id]: true }))}
              />
            ))}
          </ol>

          <PrintSheet session={session} questions={questions} />
        </>
      ) : status === "idle" && !error ? (
        <p className="no-print mt-4 border-s-2 border-pen ps-4 text-[14px] leading-7 text-slate-500">
          اختر الإعدادات ثم اضغط «أنشئ الامتحان». يستغرق الأمر نحو نصف دقيقة للمحاضرات المتوسطة.
        </p>
      ) : null}
    </div>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "focus-ring h-10 min-w-[3rem] rounded-md border px-4 text-[14px] transition-colors",
        active ? "border-brand bg-brand text-sheet" : "border-white/25 bg-sheet text-slate-300 hover:border-white/50",
      )}
    >
      {children}
    </button>
  );
}

interface QuestionCardProps {
  q: ExamQuestion;
  number: number;
  chosen: number | undefined;
  revealed: boolean;
  onChoose: (value: number) => void;
  onReveal: () => void;
}

function QuestionCard({ q, number, chosen, revealed, onChoose, onReveal }: QuestionCardProps) {
  const answered = chosen !== undefined;
  const isChoice = q.type !== "short";
  const correct = isChoice ? chosen === q.answerIndex : chosen === 1;

  return (
    <li className="sheet ruled overflow-hidden exam-item" style={{ "--margin": "3.4rem" } as React.CSSProperties}>
      <div className="grid grid-cols-[3.4rem_minmax(0,1fr)]">
        <span className="pt-4 text-center font-display text-[1.5rem] font-bold leading-none text-pen">{number}</span>
        <div className="p-4 pb-5">
          <div className="text-[16px] font-medium leading-8 text-slate-100">
            <MarkdownContent content={q.question} compact />
          </div>

          {isChoice ? (
            <ul className="exam-options mt-3 grid gap-2" role="radiogroup" aria-label={`خيارات السؤال ${number}`}>
              {q.options.map((option, optionIndex) => {
                const isChosen = chosen === optionIndex;
                const isRight = optionIndex === q.answerIndex;
                return (
                  <li key={optionIndex}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isChosen}
                      disabled={answered}
                      onClick={() => onChoose(optionIndex)}
                      className={cn(
                        "focus-ring flex w-full items-start gap-3 rounded-md border px-3.5 py-2.5 text-start text-[15px] leading-7 transition-colors",
                        !answered && "border-white/20 bg-sheet hover:border-brand hover:bg-brand/[0.04]",
                        answered && isRight && "border-tick bg-[#E6F4EC] text-slate-100",
                        answered && isChosen && !isRight && "border-pen bg-[#FCE9E7] text-slate-100",
                        answered && !isChosen && !isRight && "border-white/10 bg-sheet text-slate-500",
                      )}
                    >
                      <span className="mt-0.5 w-5 shrink-0 font-display text-[1.1rem] font-bold text-slate-500">
                        {q.type === "tf" ? "" : LETTERS[optionIndex]}
                      </span>
                      <span className="flex-1">{option}</span>
                      {answered && isRight ? <Check className="mt-1.5 h-4 w-4 shrink-0 text-tick" /> : null}
                      {answered && isChosen && !isRight ? <X className="mt-1.5 h-4 w-4 shrink-0 text-pen" /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : !revealed ? (
            <button type="button" onClick={onReveal} className={buttonStyles("secondary", "sm", "mt-3")}>
              اكشف الإجابة النموذجية
            </button>
          ) : null}

          {(isChoice && answered) || (!isChoice && revealed) ? (
            <div className="mt-4 border-t border-dashed border-white/[0.2] pt-3 text-[15px] leading-8 text-slate-300">
              {isChoice ? (
                <p className={cn("font-medium", correct ? "text-tick" : "text-pen-dark")}>
                  {correct ? "إجابة صحيحة" : `الإجابة الصحيحة: ${q.answer}`}
                </p>
              ) : (
                <div>
                  <p className="font-medium text-slate-100">الإجابة النموذجية</p>
                  <div className="mt-1">
                    <MarkdownContent content={q.answer} compact />
                  </div>
                  {chosen === undefined ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="text-[14px] text-slate-500">كيف كانت إجابتك؟</span>
                      <button type="button" onClick={() => onChoose(1)} className={buttonStyles("secondary", "sm")}>
                        كانت صحيحة
                      </button>
                      <button type="button" onClick={() => onChoose(0)} className={buttonStyles("secondary", "sm")}>
                        أخطأت
                      </button>
                    </div>
                  ) : (
                    <p className={cn("mt-2 text-[14px]", correct ? "text-tick" : "text-pen-dark")}>
                      {correct ? "سُجّلت صحيحة" : "سُجّلت خاطئة"}
                    </p>
                  )}
                </div>
              )}
              {q.explanation ? <p className="mt-2 text-slate-400">{q.explanation}</p> : null}
              <p className="mt-2 text-[13px] text-slate-500">المرجع: الصفحة {q.page}</p>
            </div>
          ) : null}
        </div>
      </div>
    </li>
  );
}

/** Print-only exam sheet followed by an answer key on its own page. */
function PrintSheet({ session, questions }: { session: StudySession; questions: ExamQuestion[] }) {
  return (
    <div className="print-only">
      <div className="print-cover">
        <h1 className="text-[18pt] font-semibold">امتحان — {session.fileName.replace(/\.pdf$/i, "")}</h1>
        <p className="mt-1 text-[10pt]">
          الصفحات {session.selectedFrom}–{session.selectedTo} • {questions.length} سؤالًا
        </p>
      </div>
      <ol>
        {questions.map((q, index) => (
          <li key={q.id} className="exam-item">
            <p className="text-[11pt] font-semibold">
              {index + 1}. {q.question}
            </p>
            {q.type === "mcq" ? (
              <ul className="exam-options mt-1 ps-5">
                {q.options.map((option, i) => (
                  <li key={i}>
                    {LETTERS[i]}) {option}
                  </li>
                ))}
              </ul>
            ) : q.type === "tf" ? (
              <p className="mt-1 ps-5">( ) صح &nbsp;&nbsp; ( ) خطأ</p>
            ) : (
              <p className="mt-6 ps-5">&nbsp;</p>
            )}
          </li>
        ))}
      </ol>

      <div className="exam-key">
        <h2 className="text-[14pt] font-semibold">مفتاح الإجابة</h2>
        <ol className="mt-2">
          {questions.map((q, index) => (
            <li key={q.id} className="exam-item">
              <p>
                <strong>{index + 1}.</strong>{" "}
                {q.type === "mcq" ? `${LETTERS[q.answerIndex]}) ${q.answer}` : q.answer}{" "}
                <span>(ص {q.page})</span>
              </p>
              {q.explanation ? <p className="text-[9.5pt]">{q.explanation}</p> : null}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
