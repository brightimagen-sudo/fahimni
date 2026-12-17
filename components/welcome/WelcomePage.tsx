"use client";

import type { LucideIcon } from "lucide-react";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  KeyRound,
  Languages,
  Layers,
  LibraryBig,
  ListChecks,
  Loader2,
  MessageCircle,
  MessageCircleQuestion,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Footer } from "@/components/landing/Footer";
import { Brand } from "@/components/ui/Brand";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import type { GoogleUser } from "@/components/access/AccessGate";
import { SITE_CONFIG } from "@/lib/siteConfig";
import { TRIAL_POLICY } from "@/lib/trial";
import { buttonStyles, inputStyles } from "@/lib/ui";

interface WelcomePageProps {
  draft: string;
  onDraftChange: (value: string) => void;
  onLogin: () => void;
  loginBusy: boolean;
  loginMessage: string | null;
  onStartTrial: () => void;
  trialBusy: boolean;
  trialMessage: string | null;
  googleUser: GoogleUser | null;
  onGoogleCredential: (credential: string) => void;
  googleBusy: boolean;
  googleMessage: string | null;
  onGoogleLogout: () => void;
}

interface Feature {
  icon: LucideIcon;
  title: string;
  text: string;
  tint: string;
}

const FEATURES: Feature[] = [
  {
    icon: BookOpen,
    title: "شرح عربي لكل صفحة",
    text: "شرح مبسّط مبني على نص محاضرتك أنت: الفكرة، لماذا هي مهمة، مثال، ومصطلحات — بلا حشو.",
    tint: "bg-brand/10 text-brand-soft",
  },
  {
    icon: GraduationCap,
    title: "ملخص للمراجعة قبل الامتحان",
    text: "حوّل الصفحات إلى أهم النقاط والتعريفات والأفكار التي يُحتمل أن تأتي في الامتحان.",
    tint: "bg-gold/15 text-gold-light",
  },
  {
    icon: ListChecks,
    title: "امتحان تفاعلي",
    text: "اختيار من متعدد، صح/خطأ، وإجابات قصيرة من مادتك، مع تصحيح وشرح لكل سؤال ورقم صفحته.",
    tint: "bg-emerald-500/10 text-tick",
  },
  {
    icon: Layers,
    title: "بطاقات مراجعة بذكاء",
    text: "بطاقات مصطلحات بجدول تكرار متباعد: يراجع معك الأصعب في وقتها، ويعيد إليك ما نسيته.",
    tint: "bg-brand/10 text-brand-soft",
  },
  {
    icon: MessageCircleQuestion,
    title: "اسأل محاضرتك",
    text: "شات يجيب من الملف، وزر «اسأل عن هذه الصفحة» بجانب كل صفحة: فهم أعمق بدل بحث طويل.",
    tint: "bg-gold/15 text-gold-light",
  },
  {
    icon: Languages,
    title: "ترجمة أمينة مع المصطلحات",
    text: "ست لغات، ترجمة كاملة تحافظ على المعنى والمصطلحات العلمية بدل الترجمة الحرفية.",
    tint: "bg-emerald-500/10 text-tick",
  },
  {
    icon: LibraryBig,
    title: "مكتبة كتب وخطة أسبوعية",
    text: "رفّ كتب جاهزة حسب مادتك، وخطة مراجعة أسبوعية تبنيها المنصة من تقدّمك.",
    tint: "bg-brand/10 text-brand-soft",
  },
  {
    icon: ShieldCheck,
    title: "ملفك يبقى عندك",
    text: "الـ PDF يُقرأ داخل متصفحك ولا يُرفع إلى خادم. الذي نستخدمه هو النص ليشرحه الذكاء الاصطناعي.",
    tint: "bg-emerald-500/10 text-tick",
  },
];

const STEPS = [
  {
    title: "ارفع محاضرتك",
    text: "PDF أو Word أو PowerPoint أو صور. نستخرج النص داخل متصفحك، وندعم الممسوح ضوئيًا بالتعرف الضوئي.",
  },
  {
    title: "اختر الصفحات وطريقة المذاكرة",
    text: "شرح مبسّط، ملخص امتحاني، أو ترجمة. تحدد النطاق الذي تريد فهمه الآن.",
  },
  {
    title: "ذاكر بذكاء",
    text: "بطاقة لكل صفحة، ثم امتحان وبطاقات مراجعة وشات — كل شيء من محاضرتك نفسها.",
  },
];

const FAQS = [
  {
    q: "شو التجربة المجانية بالضبط؟",
    a: `تجربة كاملة للمنصة لمدة ${TRIAL_POLICY.hours} ساعة تبدأ من لحظة الضغط على الزر. تستطيع رفع محاضرة وشرحها واختبار نفسك ومراجعة البطاقات، مع حدّ أقصى ${TRIAL_POLICY.aiLimit} طلب ذكاء اصطناعي يوميًا. لا تحتاج بطاقة بنكية ولا أي التزام.`,
  },
  {
    q: "هل أقدر آخذ تجربة ثانية؟",
    a: "التجربة المجانية مرة واحدة لكل جهاز/متصفح. بعد انتهاء التجربة يتوقف الوصول تلقائيًا، وإذا أعجبتك المنصة تشترك شهريًا عبر واتساب ونرسل لك مفتاح دخول دائم.",
  },
  {
    q: "شو يصير بعد انتهاء الـ 24 ساعة؟",
    a: "ينتهي مفتاح التجربة تلقائيًا وتتوقف الخدمات. يمكنك الاشتراك من زر واتساب، ونرسل لك مفتاحًا جديدًا. محاضراتك المحفوظة في «محاضراتي» تبقى على نفس المتصفح.",
  },
  {
    q: "هل ملفي بينرفع على خادمكم؟",
    a: "لا. ملف الـ PDF يُقرأ داخل متصفحك، ولا نخزّن المحاضرات. الذي يُرسل هو نص الصفحات إلى مزوّد الذكاء الاصطناعي ليعيد لك الشرح أو الترجمة. لا ترفع مستندات سرية.",
  },
  {
    q: "هل يعمل مع الملفات الممسوحة ضوئيًا؟",
    a: "نعم، عبر التعرف الضوئي (OCR) بالعربية والإنجليزية. قد يكون أبطأ من الملف النصي ويحتاج إنترنت. الملف النصي هو الأفضل دائمًا.",
  },
  {
    q: "هل الشرح بديل عن المحاضرة؟",
    a: "لا. قد يخطئ الذكاء الاصطناعي أو يغفل تفصيلة. استخدم «فَهِّمني» لتفهم وتراجع، وارجع دائمًا إلى المحاضرة الأصلية وأستاذك قبل الامتحان.",
  },
];

function FeatureCard({ feature }: { feature: Feature }) {
  const Icon = feature.icon;
  return (
    <article className="sheet flex flex-col gap-2.5 p-4 transition-colors hover:border-brand/40">
      <span className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${feature.tint}`}>
        <Icon className="h-5 w-5" />
      </span>
      <h3 className="text-[16px] font-semibold text-white">{feature.title}</h3>
      <p className="text-[13.5px] leading-7 text-slate-400">{feature.text}</p>
    </article>
  );
}

export function WelcomePage({
  draft,
  onDraftChange,
  onLogin,
  loginBusy,
  loginMessage,
  onStartTrial,
  trialBusy,
  trialMessage,
  googleUser,
  onGoogleCredential,
  googleBusy,
  googleMessage,
  onGoogleLogout,
}: WelcomePageProps) {
  const waLink = `https://wa.me/${SITE_CONFIG.whatsappNumber}?text=${encodeURIComponent(
    "مرحبًا، أريد الاشتراك في موقع فَهِّمني",
  )}`;

  return (
    <div className="min-h-screen bg-paper">
      {/* الشريط العلوي */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-paper/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Brand size="sm" />
          <nav aria-label="روابط الصفحة" className="hidden items-center gap-6 text-[13.5px] text-slate-400 lg:flex">
            <a href="#features" className="transition-colors hover:text-white">المزايا</a>
            <a href="#how" className="transition-colors hover:text-white">كيف تعمل؟</a>
            <a href="#trial" className="transition-colors hover:text-white">التجربة المجانية</a>
            <a href="#pricing" className="transition-colors hover:text-white">الأسعار</a>
            <a href="#faq" className="transition-colors hover:text-white">أسئلة شائعة</a>
          </nav>
          <a href="#login" className={buttonStyles("secondary", "sm")}>
            <KeyRound className="h-3.5 w-3.5" />
            دخول الطلاب
          </a>
        </div>
      </header>

      {/* الواجهة الرئيسية */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-40 -z-0 mx-auto h-[28rem] max-w-4xl rounded-full bg-brand/10 blur-3xl"
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-12 sm:px-6 md:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:pb-20">
          <div>
            <p className="inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-brand/[0.07] px-3 py-1.5 text-[12.5px] font-medium text-brand-soft">
              <Sparkles className="h-3.5 w-3.5" />
              منصة مذاكرة عربية مدعومة بالذكاء الاصطناعي
            </p>
            <h1 className="font-display mt-5 text-balance text-[2.5rem] font-bold leading-[1.45] text-white sm:text-[3.4rem]">
              محاضرتك الجامعية…
              <br />
              <span className="hl">أخيرًا صارت مفهومة.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[16px] leading-8 text-slate-300">
              ارفع ملف المحاضرة، و«فَهِّمني» يشرحها صفحةً بصفحة بالعربي، يلخّصها للامتحان، يترجمها،
              ويختبرك فيها — ثم يراجع معك ما نسيتَه.
            </p>

            {loginMessage ? (
              <p
                role="alert"
                className="mt-4 max-w-xl rounded-lg border border-rose-400/30 bg-rose-500/[0.07] px-3 py-2 text-[13.5px] leading-7 text-pen-dark"
              >
                {loginMessage}{" "}
                <a href="#login" className="underline underline-offset-4">تسجيل الدخول</a>
              </p>
            ) : null}
            {googleMessage ? (
              <p role="alert" className="mt-4 max-w-xl rounded-lg border border-rose-400/30 bg-rose-500/[0.07] px-3 py-2 text-[13.5px] leading-7 text-pen-dark">
                {googleMessage}
              </p>
            ) : null}

            <div className="mt-7 flex flex-wrap items-center gap-3">
              {googleUser ? (
                <button
                  type="button"
                  onClick={onStartTrial}
                  disabled={trialBusy}
                  className={buttonStyles("primary", "lg")}
                >
                  {trialBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  ابدأ تجربتك المجانية ليوم
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <GoogleSignInButton onCredential={onGoogleCredential} disabled={googleBusy} />
              )}
              <a href="#login" className={buttonStyles("secondary", "lg")}>
                <KeyRound className="h-4 w-4" />
                عندي مفتاح اشتراك
              </a>
            </div>
            {googleBusy ? (
              <p className="mt-2 flex items-center gap-2 text-[13px] text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                جارٍ تسجيل الدخول بجوجل…
              </p>
            ) : googleUser ? (
              <p className="mt-2 text-[13px] text-slate-400">
                مسجّل بجوجل: <strong className="text-slate-200">{googleUser.name}</strong> ·{" "}
                <button type="button" onClick={onGoogleLogout} className="text-brand-soft underline underline-offset-4">
                  تغيير الحساب
                </button>
              </p>
            ) : (
              <p className="mt-2 text-[13px] leading-7 text-slate-500">
                سجّل بجوجل أولًا (ثانية واحدة) — بعدها تقدر تبدأ التجربة المجانية أو تربط مفتاح اشتراكك.
              </p>
            )}

            <p className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-7 text-slate-500">
              <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> تجربة {TRIAL_POLICY.hours} ساعة</span>
              <span aria-hidden="true">·</span>
              <span>حتى {TRIAL_POLICY.aiLimit} طلب ذكاء اصطناعي يوميًا</span>
              <span aria-hidden="true">·</span>
              <span>جهاز واحد</span>
              <span aria-hidden="true">·</span>
              <span>بدون بطاقة</span>
            </p>

            {trialMessage ? (
              <p role="alert" className="mt-3 max-w-xl rounded-lg border border-rose-400/30 bg-rose-500/[0.07] px-3 py-2 text-[13.5px] leading-7 text-pen-dark">
                {trialMessage}{" "}
                <a href={waLink} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                  تواصل عبر واتساب
                </a>
              </p>
            ) : null}
          </div>

          {/* معاينة توضيحية لبطاقة صفحة */}
          <div aria-hidden="true" className="relative mx-auto w-full max-w-md lg:max-w-none">
            <div className="sheet ruled relative overflow-hidden" style={{ "--margin": "2.6rem" } as React.CSSProperties}>
              <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3 ps-12">
                <span className="text-[12.5px] text-slate-500">صفحة 12</span>
                <span className="rounded-full border border-brand/25 bg-brand/[0.07] px-2.5 py-0.5 text-[12px] text-brand-soft">
                  شرح مبسّط
                </span>
              </div>
              <div className="px-4 pb-5 pt-4 ps-12">
                <p className="font-display text-[1.5rem] font-bold leading-snug text-white">توزيع العينات</p>
                <div className="mt-3 rounded-lg border border-gold/25 bg-gold/[0.06] p-3 text-[13.5px] leading-7 text-slate-200">
                  <span className="font-semibold text-gold-light">الخلاصة: </span>
                  العيّنة العشوائية البسيطة تعطي كل فرد فرصة متساوية للاختيار، وهذا ما يجعل التعميم ممكنًا.
                </div>
                <p className="mt-4 text-[13.5px] font-semibold text-brand-soft">الشرح</p>
                <p className="mt-1 text-[13.5px] leading-7 text-slate-300">
                  تخيّل أنك تسحب اسمًا من صندوق مغلق دون النظر… كل اسم له نفس الفرصة، وهنا يبدأ الفرق
                  بين عيّنة متحيزة وعيّنة عشوائية.
                </p>
                <ul className="mt-3 space-y-1.5 text-[13.5px] leading-7 text-slate-400">
                  <li>• لماذا ناخذ عيّنة بدل عدّ كل المجتمع؟</li>
                  <li>• الفرق بين العيّنة العشوائية البسيطة والطبقية.</li>
                  <li>• خطأ المعاينة: يكبر مع صغر العيّنة.</li>
                </ul>
                <div className="mt-4 flex flex-wrap gap-1.5 text-[12px] text-slate-500">
                  <span className="rounded-full border border-white/15 px-2 py-0.5">بطاقة مراجعة</span>
                  <span className="rounded-full border border-white/15 px-2 py-0.5">سؤال امتحاني</span>
                  <span className="rounded-full border border-white/15 px-2 py-0.5">اسأل هذه الصفحة</span>
                </div>
              </div>
            </div>
            <div className="sheet absolute -bottom-5 left-4 hidden max-w-[15rem] -rotate-2 items-center gap-2 p-3 text-[12.5px] text-slate-300 sm:flex">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-tick" />
              كل رقم ومصطلح من محاضرتك، مو من الخيال.
            </div>
          </div>
        </div>
      </section>

      {/* المزايا */}
      <section id="features" className="scroll-mt-20 border-t border-white/[0.12]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <p className="text-[13px] font-semibold text-brand-soft">كل ما تحتاجه للمذاكرة… بمكان واحد</p>
          <h2 className="font-display mt-1 text-balance text-[2.1rem] font-bold leading-[1.45] text-white sm:text-[2.7rem]">
            مش بس ملخّص — فهم يوصلك للامتحان.
          </h2>
          <p className="mt-2 max-w-2xl text-[15px] leading-8 text-slate-400">
            ابدأ من محاضرتك نفسها: شرح واضح، مراجعة مركّزة، ثم تدريب. كل شيء يُبنى على النص الفعلي للملف.
          </p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => (
              <FeatureCard key={feature.title} feature={feature} />
            ))}
          </div>
        </div>
      </section>

      {/* كيف تعمل */}
      <section id="how" className="scroll-mt-20 border-t border-white/[0.12]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <p className="text-[13px] font-semibold text-brand-soft">ثلاث خطوات فقط</p>
          <h2 className="font-display mt-1 text-[2.1rem] font-bold leading-[1.45] text-white sm:text-[2.7rem]">كيف تعمل المنصة؟</h2>
          <ol className="mt-8 grid gap-3 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="sheet p-5">
                <span className="font-display text-[2.4rem] font-bold leading-none text-pen" aria-hidden="true">
                  {index + 1}
                </span>
                <h3 className="mt-3 text-[17px] font-semibold text-white">{step.title}</h3>
                <p className="mt-2 text-[14px] leading-8 text-slate-400">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* التجربة المجانية */}
      <section id="trial" className="scroll-mt-20 border-t border-white/[0.12]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <div className="rounded-2xl border border-brand/30 bg-sheet p-6 shadow-glow sm:p-10">
            <div className="grid items-center gap-7 lg:grid-cols-[1.15fr_0.85fr]">
              <div>
                <p className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1 text-[12.5px] font-medium text-brand-soft">
                  <Sparkles className="h-3.5 w-3.5" />
                  تجربة مجانية — بدون بطاقة
                </p>
                <h2 className="font-display mt-3 text-balance text-[2rem] font-bold leading-[1.5] text-white sm:text-[2.5rem]">
                  جرّب فَهِّمني {TRIAL_POLICY.hours} ساعة… واحكم بنفسك.
                </h2>
                <p className="mt-2 max-w-xl text-[15px] leading-8 text-slate-400">
                  بدل ما تقرأ عن المزايا، افتح محاضرتك الحقيقية وشوف الفرق. التجربة تبدأ فورًا وتنتهي
                  تلقائيًا بعد {TRIAL_POLICY.hours} ساعة — بدون أي التزام.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  {googleUser ? (
                    <button
                      type="button"
                      onClick={onStartTrial}
                      disabled={trialBusy}
                      className={buttonStyles("primary", "lg")}
                    >
                      {trialBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                      ابدأ التجربة المجانية الآن
                    </button>
                  ) : (
                    <a href="#login" className={buttonStyles("primary", "lg")}>
                      <KeyRound className="h-4 w-4" />
                      سجّل بجوجل أولًا
                    </a>
                  )}
                  <span className="text-[13px] text-slate-500">تجربة واحدة لكل حساب جوجل</span>
                </div>
                {trialMessage ? (
                  <p role="alert" className="mt-3 rounded-lg border border-rose-400/30 bg-rose-500/[0.07] px-3 py-2 text-[13.5px] leading-7 text-pen-dark">
                    {trialMessage}
                  </p>
                ) : null}
              </div>
              <ul className="grid gap-2.5 text-[14.5px] leading-7 text-slate-300">
                {[
                  `كل الميزات متاحة خلال التجربة`,
                  `حتى ${TRIAL_POLICY.aiLimit} طلب ذكاء اصطناعي يوميًا`,
                  "مدة كاملة 24 ساعة من لحظة البدء",
                  "بدون بطاقة بنكية أو التزام",
                  "يتوقف الوصول تلقائيًا عند انتهاء المدة",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-tick" />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* الأسعار */}
      <section id="pricing" className="scroll-mt-20 border-t border-white/[0.12]">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-14 sm:px-6 sm:py-16 lg:grid-cols-[1fr_0.9fr]">
          <div>
            <p className="text-[13px] font-semibold text-brand-soft">بعد التجربة</p>
            <h2 className="font-display mt-1 text-[2.1rem] font-bold leading-[1.45] text-white sm:text-[2.7rem]">
              اشتراك واحد، وكل مذاكرتك أسهل.
            </h2>
            <p className="mt-3 max-w-xl text-[15px] leading-8 text-slate-400">
              اشتراك شهري يفتح لك كل ميزات المنصة: شرح غير محدود الصفحات ضمن حدّك اليومي، اختبارات، بطاقات،
              شات، وكتب المكتبة. الدفع حاليًا بتحويل مباشر والتواصل عبر واتساب.
            </p>
            <ul className="mt-5 grid gap-2 text-[14.5px] leading-7 text-slate-300">
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-tick" /> كل الميزات في المنصة</li>
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-tick" /> مفتاح دخول يعمل على أكثر من جهاز حسب الباقة</li>
              <li className="flex items-start gap-2"><CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-tick" /> محاضراتك وملاحظاتك محفوظة على جهازك</li>
            </ul>
          </div>
          <div className="sheet p-6 sm:p-8">
            <p className="text-[13px] font-medium text-slate-500">الاشتراك الشهري</p>
            <p className="mt-3 flex flex-wrap items-baseline gap-2">
              <span className="text-[15px] text-slate-500">بدل</span>
              <s className="text-[16px] text-slate-500 decoration-pen decoration-2">{SITE_CONFIG.oldPriceText}</s>
              <strong className="hl font-display text-[2.3rem] font-bold leading-tight text-white">{SITE_CONFIG.priceText}</strong>
            </p>
            <p className="mt-3 text-[14px] leading-8 text-slate-400">{SITE_CONFIG.paymentHint}</p>
            <a href={waLink} target="_blank" rel="noopener noreferrer" className={buttonStyles("gold", "lg", "mt-5 w-full")}>
              <MessageCircle className="h-4 w-4" />
              تواصل عبر واتساب للاشتراك
            </a>
            <p className="mt-3 text-center text-[12.5px] leading-6 text-slate-500">
              عندك مفتاح؟{" "}
              <a href="#login" className="text-brand-soft underline underline-offset-4">سجّل دخولك من هنا</a>
            </p>
          </div>
        </div>
      </section>

      {/* الأسئلة الشائعة */}
      <section id="faq" className="scroll-mt-20 border-t border-white/[0.12]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-16">
          <p className="text-[13px] font-semibold text-brand-soft">إجابات سريعة</p>
          <h2 className="font-display mt-1 text-[2.1rem] font-bold leading-[1.45] text-white sm:text-[2.7rem]">أسئلة قبل أن تبدأ</h2>
          <div className="mt-6 max-w-3xl divide-y divide-dashed divide-white/[0.2] border-y border-dashed border-white/[0.2]">
            {FAQS.map((item) => (
              <details key={item.q} className="group py-1">
                <summary className="focus-ring flex cursor-pointer list-none items-center justify-between gap-4 rounded-md py-4 text-[15.5px] font-medium text-white [&::-webkit-details-marker]:hidden">
                  {item.q}
                  <span aria-hidden="true" className="font-display text-[1.6rem] leading-none text-pen transition-transform duration-200 group-open:rotate-45">+</span>
                </summary>
                <p className="pb-5 text-[14.5px] leading-8 text-slate-400">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* تسجيل الدخول بالمفتاح */}
      <section id="login" className="scroll-mt-20 border-t border-white/[0.12]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
          <div className="sheet mx-auto max-w-xl p-6 sm:p-8">
            <h2 className="flex items-center gap-2 text-[1.25rem] font-semibold text-white">
              <KeyRound className="h-4 w-4 text-brand" />
              عندك مفتاح اشتراك؟
            </h2>
            {!googleUser ? (
              <div className="mt-4">
                <p className="text-[14px] leading-8 text-slate-400">
                  أول خطوة: سجّل دخولك بحساب جوجل. بعدها اربط مفتاح الاشتراك — المفتاح رح ينربط بحسابك وجهازك تلقائيًا.
                </p>
                <div className="mt-3">
                  <GoogleSignInButton onCredential={onGoogleCredential} disabled={googleBusy} />
                </div>
                {googleBusy ? (
                  <p className="mt-2 flex items-center gap-2 text-[13px] text-slate-400">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    جارٍ تسجيل الدخول بجوجل…
                  </p>
                ) : null}
                {googleMessage ? (
                  <p role="alert" className="mt-3 text-[13.5px] leading-6 text-pen-dark">{googleMessage}</p>
                ) : null}
                {loginMessage ? (
                  <p role="alert" className="mt-3 text-[13.5px] leading-6 text-pen-dark">{loginMessage}</p>
                ) : null}
              </div>
            ) : (
              <>
                <p className="mt-2 text-[13px] leading-7 text-slate-400">
                  مسجّل بجوجل باسم <strong className="text-slate-200">{googleUser.name}</strong> ({googleUser.email}) ·{" "}
                  <button type="button" onClick={onGoogleLogout} className="text-brand-soft underline underline-offset-4">
                    تغيير الحساب
                  </button>
                </p>
                <p className="mt-3 text-[14px] leading-7 text-slate-400">
                  أدخل المفتاح الذي وصلك عبر واتساب، أو مفتاح تجربتك إن كان لديك. المفتاح يبدأ بـ
                  <code dir="ltr" className="mx-1 rounded bg-white/10 px-1.5 py-0.5 text-[12.5px]">FHM-</code>.
                </p>
                <label htmlFor="access-code" className="mt-4 block text-[13.5px] font-medium text-slate-300">
                  مفتاح الاشتراك
                </label>
                <input
                  id="access-code"
                  dir="ltr"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={draft}
                  onChange={(event) => onDraftChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") onLogin();
                  }}
                  placeholder="FHM-XXXX-XXXX-XXXX"
                  className={`${inputStyles} mt-1.5 text-center tracking-wider`}
                />
                {loginMessage ? (
                  <p role="alert" className="mt-3 text-[13.5px] leading-6 text-pen-dark">{loginMessage}</p>
                ) : null}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onLogin}
                    disabled={loginBusy || googleBusy}
                    className={buttonStyles("primary", "md")}
                  >
                    {loginBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                    دخول وربط المفتاح
                  </button>
                  <span className="text-[13px] text-slate-500">ما عندك مفتاح؟ ابدأ <a href="#trial" className="text-brand-soft underline underline-offset-4">التجربة المجانية</a>.</span>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
