import Link from "next/link";
import { Brand } from "@/components/ui/Brand";
import { SITE_CONFIG } from "@/lib/siteConfig";

export const metadata = { title: "شروط الاستخدام — فَهِّمني" };

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-paper px-4 py-10 text-slate-300 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between gap-3">
          <Brand size="md" />
          <Link href="/" className="text-[13.5px] text-brand-soft underline underline-offset-4">رجوع للموقع</Link>
        </div>
        <article className="sheet mt-6 p-6 leading-8 sm:p-8">
          <h1 className="font-display text-[2rem] font-bold text-white">شروط الاستخدام</h1>
          <p className="mt-2 text-[13px] text-slate-500">آخر تحديث: 17/12/2026</p>
          <h2 className="mt-6 text-[18px] font-semibold text-white">طبيعة الخدمة</h2>
          <p className="mt-2 text-[14.5px]">
            «فَهِّمني» أداة مساعدة للمذاكرة تعتمد على الذكاء الاصطناعي. الشرح والملخصات والأسئلة قد تخطئ أو تختصر؛
            المحاضرة الأصلية ومصدر المادة هما المرجع الأول دائمًا. لا تعتمد على الشرح وحده كبديل عن الدراسة.
          </p>
          <h2 className="mt-6 text-[18px] font-semibold text-white">الاشتراك والتجربة والنقاط</h2>
          <ul className="mt-2 list-disc space-y-1.5 ps-5 text-[14.5px]">
            <li>الاشتراك شهري، والتفعيل/التجديد يتم عبر واتساب. مدة التجربة المجانية 24 ساعة وبحد طلب محدود، وتجربة واحدة لكل حساب جوجل.</li>
            <li>نقاط فَهِّمني اختيارية، ويمكن تغيير شروطها أو مكافآتها عند الحاجة مع الإعلان داخل الموقع.</li>
            <li>ممنوع مشاركة مفتاح الاشتراك أو بيعه؛ المفتاح يُربط بحساب جوجل ومسجّل على جهاز واحد.</li>
            <li>أي استخدام آلي لإساءة استعمال الخدمة أو النقاط قد يؤدي إلى إيقاف المفتاح.</li>
          </ul>
          <h2 className="mt-6 text-[18px] font-semibold text-white">الأصدقاء والشات المؤقت</h2>
          <p className="mt-2 text-[14.5px]">
            احترم زملاءك: ممنوع الإساءة أو الإزعاج أو نشر محتوى مخالف. الشات المؤقت للرسائل السريعة فقط ولا يُخزن
            سجلّ محادثات، لذلك لا يمكننا استرجاع الرسائل. أي إساءة تُبلّغ عبر واتساب قد تؤدي لحجب الحساب.
          </p>
          <h2 className="mt-6 text-[18px] font-semibold text-white">التواصل</h2>
          <p className="mt-2 text-[14.5px]">
            لأي استفسار أو مشكلة في التفعيل: واتساب <span dir="ltr" className="text-slate-200">{SITE_CONFIG.whatsappNumber}</span>.
          </p>
        </article>
      </div>
    </main>
  );
}
