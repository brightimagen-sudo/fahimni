"use client";

import { Loader2, LogOut, MessageCircle, Sparkles, Star } from "lucide-react";
import { Brand } from "@/components/ui/Brand";
import { PointsButton } from "./PointsButton";
import { usePoints } from "./PointsProvider";
import { SITE_CONFIG } from "@/lib/siteConfig";
import { POINTS_POLICY } from "@/lib/points";
import { buttonStyles } from "@/lib/ui";

/** تظهر لصاحب مفتاح صالح لكن اشتراكه منتهٍ — عشان يقدر يشوف نقاطه ويستبدلها. */
export function ExpiredAccountPage({ onLogout }: { onLogout: () => void }) {
  const { summary, loading, error, open, refresh } = usePoints();
  const waLink = `https://wa.me/${SITE_CONFIG.whatsappNumber}?text=${encodeURIComponent(
    "مرحبًا، أريد تجديد اشتراكي في موقع فَهِّمني",
  )}`;

  return (
    <main className="min-h-screen bg-paper px-4 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-lg">
        <div className="flex items-center justify-between gap-3">
          <Brand size="md" />
          <PointsButton />
        </div>

        <section className="sheet mt-6 p-6 sm:p-8">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-gold/30 bg-gold/[0.08] px-3 py-1 text-[12px] font-medium text-gold-light">
            <Sparkles className="h-3.5 w-3.5" />
            انتهى الاشتراك
          </p>
          <h1 className="font-display mt-3 text-balance text-[1.9rem] font-bold leading-[1.5] text-white">
            اشتراكك انتهى… بس نقاطك لسا معك.
          </h1>
          <p className="mt-2 text-[14px] leading-8 text-slate-400">
            مفتاحك محفوظ على هذا الجهاز، ونقاط فَهِّمني ما بتضيع. تقدر تشوف رصيدك وتستبدله، وإذا عندك
            <strong className="text-slate-200"> {POINTS_POLICY.freeMonthCost} نقطة</strong> بترجع تكمل شهر كامل فورًا.
          </p>

          <div className="mt-5 rounded-xl border border-gold/25 bg-gold/[0.06] p-4">
            <p className="flex items-center gap-1.5 text-[12.5px] text-slate-400">
              <Star className="h-3.5 w-3.5 fill-gold-light text-gold-light" />
              رصيدك من نقاط فَهِّمني
            </p>
            {loading && !summary ? (
              <p className="mt-2 flex items-center gap-2 text-[14px] text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                نحمّل رصيدك…
              </p>
            ) : summary ? (
              <p className="font-display mt-1 text-[2.4rem] font-bold leading-none text-white">
                {summary.balance}
                <span className="ms-2 text-[14px] font-normal text-slate-400">نقطة</span>
              </p>
            ) : error ? (
              <div className="mt-2">
                <p role="alert" className="text-[13px] leading-7 text-pen-dark">{error}</p>
                <button type="button" onClick={() => void refresh()} className={buttonStyles("secondary", "sm", "mt-2")}>
                  إعادة المحاولة
                </button>
              </div>
            ) : null}
          </div>

          <button type="button" onClick={open} className={buttonStyles("primary", "lg", "mt-4 w-full")}>
            <Star className="h-4 w-4" />
            افتح نقاطي وخيارات الاستبدال
          </button>

          <ul className="mt-4 grid gap-1.5 text-[13px] leading-7 text-slate-400">
            <li>• <strong className="text-slate-200">{POINTS_POLICY.servicesCost} نقطة</strong> → خدمتان مجانًا لمدة {POINTS_POLICY.servicesDays} أيام.</li>
            <li>• <strong className="text-slate-200">{POINTS_POLICY.discountCost} نقطة</strong> → كود خصم {POINTS_POLICY.discountPercent}% على الاشتراك الشهري.</li>
            <li>• <strong className="text-slate-200">{POINTS_POLICY.freeMonthCost} نقطة</strong> → شهر اشتراك كامل مجانًا.</li>
          </ul>

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
            <a href={waLink} target="_blank" rel="noopener noreferrer" className={buttonStyles("gold", "md")}>
              <MessageCircle className="h-4 w-4" />
              تجديد الاشتراك عبر واتساب
            </a>
            <button type="button" onClick={onLogout} className={buttonStyles("ghost", "sm")}>
              <LogOut className="h-3.5 w-3.5" />
              مفتاح ثاني / تسجيل الخروج
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
