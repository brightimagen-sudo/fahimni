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

## لوحة التحكم
الرابط: `https://موقعك.netlify.app/admin` ويحتاج المتغير ADMIN_PASSWORD. من اللوحة تنشئ المفاتيح (يوم/10 أيام/30 يوم) وتجدّدها وتوقفها وتصفّر الجهاز.
