"use client";

import { Uploader } from "@/components/upload/Uploader";
import { ApiKeyPanel } from "@/components/upload/ApiKeyPanel";
import { ExperientialKeyPanel } from "@/components/upload/ExperientialKeyPanel";
import { ModelSettingsBar } from "@/components/upload/ModelSettingsBar";
import type { ProviderStatus, StudySession } from "@/lib/types";

interface LandingHeroProps {
  providerStatus: ProviderStatus | null;
  checkingProvider: boolean;
  onComplete: (session: StudySession) => void;
}

/** The first screen is the upload box and nothing else. */
export function LandingHero({ providerStatus, checkingProvider, onComplete }: LandingHeroProps) {
  return (
    <section id="uploader" aria-labelledby="hero-title" className="scroll-mt-16">
      <div className="mx-auto flex max-w-3xl flex-col justify-center px-4 pb-12 pt-8 sm:px-6 sm:pt-12 md:min-h-[calc(100svh-4rem)] md:pb-16">
        <h1
          id="hero-title"
          className="font-display text-balance text-center text-[2.3rem] font-bold leading-[1.5] text-white sm:text-[3.2rem]"
        >
          ارفع محاضرة وابدأ الفهم
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-center text-[16px] leading-8 text-slate-400">
          شرح عربي لكل صفحة، وترجمة، وامتحان من محاضرتك.
        </p>

        <div className="mt-7 sm:mt-9">
          <Uploader
            providerStatus={providerStatus}
            checkingProvider={checkingProvider}
            onComplete={onComplete}
          />
        </div>

        {/* لوحة الموديل أولًا في الأعلى، ثم المفاتيح في مكان قريب ومستقل */}
        <div className="mt-6 grid gap-5">
          <ModelSettingsBar />
          <section aria-labelledby="ai-keys-title" className="grid gap-4">
            <h2 id="ai-keys-title" className="px-1 text-[14px] font-semibold text-slate-300">
              مفاتيح الذكاء الاصطناعي
            </h2>
            <ApiKeyPanel serverConfigured={Boolean(providerStatus?.configured)} />
            <ExperientialKeyPanel />
          </section>
        </div>
      </div>
    </section>
  );
}
