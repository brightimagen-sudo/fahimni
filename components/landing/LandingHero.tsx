"use client";

import { Uploader } from "@/components/upload/Uploader";
import { AnnotatedSlide } from "./AnnotatedSlide";
import type { ProviderStatus, StudySession } from "@/lib/types";

interface LandingHeroProps {
  providerStatus: ProviderStatus | null;
  checkingProvider: boolean;
  onComplete: (session: StudySession) => void;
}

export function LandingHero({ providerStatus, checkingProvider, onComplete }: LandingHeroProps) {
  return (
    <section id="assistant" className="scroll-mt-28 border-t border-white/[0.12]">
      <div className="mx-auto max-w-6xl px-4 pb-14 pt-10 sm:px-6 sm:pt-14 lg:pb-20 lg:pt-16">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:gap-14">
          <div className="min-w-0">
            <h2 className="font-display text-balance text-[2rem] font-bold leading-[1.35] text-white sm:text-[2.5rem]">
              كل صفحة من محاضرتك، مشروحة بجانبها.
            </h2>
            <p className="mt-5 max-w-[34rem] text-[16px] leading-9 text-slate-400">
              ارفع ملف PDF بأي لغة. تحصل على شرح عربي لكل صفحة بنفس ترتيبها، وترجمة
              كاملة للنص، وامتحان من المحاضرة نفسها يذكر لك رقم الصفحة بعد كل إجابة.
            </p>

            <div className="mt-9 hidden lg:block">
              <AnnotatedSlide />
            </div>
          </div>

          <div className="min-w-0">
            <Uploader
              providerStatus={providerStatus}
              checkingProvider={checkingProvider}
              onComplete={onComplete}
            />
            <p className="mt-3 text-[13px] leading-6 text-slate-500">
              يعمل بمفتاح Gemini أو أي مزوّد متوافق مع OpenAI. يُستخرج النص داخل
              متصفحك، ولا يُحفظ ملفك على أي خادم.
            </p>
          </div>
        </div>

        <div className="mt-10 lg:hidden">
          <AnnotatedSlide />
        </div>
      </div>
    </section>
  );
}
