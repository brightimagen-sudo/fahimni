"use client";

import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { deleteLecture, listLectures, loadLecture, type LectureMeta } from "@/lib/library";
import type { StudySession } from "@/lib/types";

interface LibraryProps {
  onOpen: (session: StudySession) => void;
}

const SPINES = ["#1B2A9A", "#A8251C", "#146B42", "#7A5200", "#46526F", "#5B2A86"];

function spineColor(id: string): string {
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) sum += id.charCodeAt(i);
  return SPINES[sum % SPINES.length];
}

/** Saved lectures stand on a shelf like books; taller spines are longer files. */
export function Library({ onOpen }: LibraryProps) {
  const [lectures, setLectures] = useState<LectureMeta[] | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const refresh = useCallback(async () => setLectures(await listLectures()), []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!lectures || lectures.length === 0) return null;

  const open = async (id: string) => {
    setOpening(id);
    const session = await loadLecture(id);
    setOpening(null);
    if (session) onOpen(session);
  };

  const remove = async (id: string) => {
    await deleteLecture(id);
    await refresh();
  };

  return (
    <section id="library" className="scroll-mt-20 border-t border-white/[0.12]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <h2 className="font-display text-balance text-[2.2rem] font-bold leading-[1.45] text-white sm:text-[2.8rem]">محاضراتي</h2>
        <p className="mt-1 max-w-xl text-[15px] leading-8 text-slate-400">
          محفوظة في هذا المتصفح فقط. افتح أي محاضرة لتكمل من حيث توقفت.
        </p>

        <div className="mt-6 overflow-x-auto pb-1">
          <ul className="flex min-h-[13rem] items-end gap-2 border-b-[6px] border-[#C9CFDD] px-3">
            {lectures.map((lecture) => {
              const height = 150 + Math.min(70, Math.round(lecture.total * 1.2));
              const width = 46 + Math.min(26, Math.round(lecture.total / 3));
              const complete = lecture.doneCount >= lecture.total;
              return (
                <li key={lecture.id} className="group relative shrink-0">
                  <button
                    type="button"
                    onClick={() => open(lecture.id)}
                    disabled={opening === lecture.id}
                    aria-label={`افتح ${lecture.title}، ${lecture.doneCount} من ${lecture.total} صفحة`}
                    title={lecture.title}
                    className="focus-ring relative flex flex-col items-center justify-between rounded-t-[4px] py-3 text-[#FFFFFF] transition-transform duration-150 group-hover:-translate-y-2 disabled:opacity-60"
                    style={{ height, width, background: spineColor(lecture.id) }}
                  >
                    <span className="block h-1 w-6 rounded-full bg-[#FFE14D]" aria-hidden="true" />
                    <span
                      dir="auto"
                      className="font-display line-clamp-1 max-h-[8.5rem] overflow-hidden text-[1.05rem] font-bold leading-tight [text-orientation:mixed] [writing-mode:vertical-rl]"
                    >
                      {lecture.title}
                    </span>
                    <span className="font-display text-[0.95rem] leading-none" dir="ltr">
                      {complete ? `${lecture.total}` : `${lecture.doneCount}/${lecture.total}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(lecture.id)}
                    aria-label={`احذف ${lecture.title} من المكتبة`}
                    className="focus-ring absolute -top-2 start-0 hidden h-6 w-6 place-items-center rounded-full border border-white/[0.2] bg-sheet text-slate-500 hover:text-pen group-focus-within:grid group-hover:grid"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
