# نشر فَهِّمني على Netlify (نسخة الاشتراك)

> هذا الموقع يحتوي خادمًا (حماية المفاتيح والذكاء الاصطناعي)، لذلك **لا يصلح سحب الملف المضغوط وإفلاته** في Netlify.
> الطريقة: ارفع المجلد إلى GitHub ثم اربطه بـ Netlify (Import from Git).

## المتغيرات المطلوبة (Site configuration → Environment variables)
| الاسم | القيمة |
|---|---|
| SUPABASE_URL | من Supabase → Project Settings → API → Project URL |
| SUPABASE_SERVICE_ROLE_KEY | من نفس الصفحة → service_role (سرّي) |
| API_PROVIDER | gemini |
| API_KEY | مفتاح Gemini الخاص بك |
| API_MODEL | (اختياري) اسم الموديل |
| ADMIN_PASSWORD | كلمة سر لوحة التحكم /admin (8 أحرف على الأقل) |

بعد إضافة المتغيرات اعمل: Deploys → Trigger deploy → Clear cache and deploy site.

## إضافة كتب جديدة
ملفات الكتب في `content/library/books` (خاصة بالمشتركين، ليست في public). بعد إضافة كتاب جديد ارفع التعديل إلى GitHub ويُعاد النشر تلقائيًا.

## ملاحظات
- الشرح صفحة بصفحة ليناسب مهلة Netlify المجانية (10 ث). عند ظهور «تعذّر شرح هذه الصفحة» اضغط إعادة المحاولة.
- تعديل رقم واتساب وسعر الاشتراك: ملف `lib/siteConfig.ts`.

---

## تحديث 2026-12-17 — متغيرات وترقية جديدة

> التفاصيل الكاملة في `UPGRADE-2026-12-17.md`.

1. **قاعدة البيانات:** شغّل `supabase/migrations/20261217_improvements.sql` مرة واحدة في Supabase → SQL Editor
   (يضيف `error_logs` و`reminder_log` فقط ولا يمس الجداول الحالية).
2. **رف الكتب من لوحة الأدمن (اختياري):**
   - `GITHUB_TOKEN`: توكن Fine-grained على مستودع الموقع فقط بصلاحية Contents: Read and write.
   - `GITHUB_REPOSITORY=owner/repo` · اختياري `GITHUB_BRANCH` (وإلا الفرع الافتراضي).
3. **تذكيرات واتساب التلقائية (اختياري):**
   - `WHATSAPP_TOKEN` · `WHATSAPP_PHONE_NUMBER_ID` · `WHATSAPP_TEMPLATE_EXPIRY` · `WHATSAPP_TEMPLATE_WELCOME`
     · `WHATSAPP_TEMPLATE_LANG=ar`.
   - القالبان يجب أن يكونا معتمدين (Utility). ترتيب الحقول: انظر `.env.example` / `UPGRADE-2026-12-17.md`.
   - `CRON_SECRET`: سر لحماية `/api/cron/reminders`؛ المهمة المجدولة `netlify/functions/reminders.mjs` تعمل
     يوميًا 6:00 UTC (9:00 عمّان). يمكن تشغيل التذكيرات يدويًا من تبويب «التذكيرات» في `/admin`.
4. **`NEXT_PUBLIC_SITE_URL`** مستحسن لروابط القوالب و OpenRouter.
5. بعد إضافة المتغيرات: Deploys → Trigger deploy → Clear cache and deploy site. ثم لاحظ تبويبات `/admin`
   الجديدة: «رف الكتب» · «صحة النظام» · «التذكيرات».

## لوحة التحكم
الرابط: `https://موقعك.netlify.app/admin` ويحتاج المتغير ADMIN_PASSWORD. من اللوحة تنشئ المفاتيح (يوم/10 أيام/30 يوم) وتجدّدها وتوقفها وتصفّر الجهاز.
