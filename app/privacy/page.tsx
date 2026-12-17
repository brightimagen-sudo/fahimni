import Link from "next/link";
import { Brand } from "@/components/ui/Brand";
import { SITE_CONFIG } from "@/lib/siteConfig";

export const metadata = { title: "سياسة الخصوصية — فَهِّمني" };

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-paper px-4 py-10 text-slate-300 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between gap-3">
          <Brand size="md" />
          <Link href="/" className="text-[13.5px] text-brand-soft underline underline-offset-4">رجوع للموقع</Link>
        </div>
        <article className="sheet mt-6 p-6 leading-8 sm:p-8">
          <h1 className="font-display text-[2rem] font-bold text-white">سياسة الخصوصية</h1>
          <p className="mt-2 text-[13px] text-slate-500">آخر تحديث: 17/12/2026</p>
          <h2 className="mt-6 text-[18px] font-semibold text-white">شو بنجمع؟</h2>
          <ul className="mt-2 list-disc space-y-1.5 ps-5 text-[14.5px] text-slate-300">
            <li>بريدك واسمك وصورة حسابك من جوجل، عند اختيارك «تسجيل الدخول بجوجل».</li>
            <li>مفتاح الاشتراك، ومعرّف الجهاز (بصيغة مشفّرة/هاش) لربط المفتاح بحسابك وجهازك.</li>
            <li>قائمة أصدقائك وطلبات الصداقة، وآخر ظهور وحالة «يدرس الآن» أثناء استخدامك الموقع.</li>
            <li>نقاط فَهِّمني: أسماء الملفات التي ربحت منها نقاطًا فقط، دون تخزين ملفاتك.</li>
          </ul>
          <h2 className="mt-6 text-[18px] font-semibold text-white">الشات المؤقت</h2>
          <p className="mt-2 text-[14.5px]">
            رسائل الشات المؤقت تُرسل عبر خدمة Realtime فقط ولا تُحفظ في قاعدة بيانات فَهِّمني ولا في متصفحك،
            وتختفي من الذاكرة عند إغلاق المحادثة أو بعد مدة قصيرة. أي رسائل تصل لصديق غير متصل لا تُخزَّن.
          </p>
          <h2 className="mt-6 text-[18px] font-semibold text-white">ملفات المحاضرات</h2>
          <p className="mt-2 text-[14.5px]">
            ملف الـ PDF يُقرأ داخل متصفحك. النص المُستخرج يُرسل إلى مزوّد الذكاء الاصطناعي لتوليد الشرح/الترجمة/الاختبار.
            محاضراتك وملاحظاتك تُخزَّن في مكتبة المتصفح على جهازك (IndexedDB).
          </p>
          <h2 className="mt-6 text-[18px] font-semibold text-white">مين يشوف بياناتك؟</h2>
          <p className="mt-2 text-[14.5px]">
            حسابك في Supabase، والدفع/التجديد يتم عبر واتساب. قائمة أصدقائك تظهر فقط للأصدقاء المقبولين
            (الاسم والصورة وحالة الدراسة). ما بنبيع بياناتك ولا نعرض إعلانات. لو أردت حذف حسابك أو فكّ ربط جهازك،
            تواصل معنا على واتساب: <span dir="ltr" className="text-slate-200">{SITE_CONFIG.whatsappNumber}</span>.
          </p>
          <p className="mt-6 text-[13px] leading-7 text-slate-500">
            بالاستمرار باستخدام «فَهِّمني» فأنت توافق على هذه السياسة وعلى شروط الاستخدام.
          </p>
        </article>
      </div>
    </main>
  );
}
