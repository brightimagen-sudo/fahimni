# دليل مكتبة المواد (فَهِّمني)

## الفكرة
كل كتاب ملف JSON واحد في `public/library/books/<id>.json`. الفهرس والبحث يُبنيان تلقائيًا (`npm run library:index`، ويعمل تلقائيًا مع `npm run dev` و`npm run build`).

## إضافة كتاب جديد
**من لوحة الأدمن (جديد):** `/admin` → «رف الكتب» → «كتاب جديد» أو «استيراد JSON» أو «تحرير» لكتاب قائم،
ثم «حفظ ونشر (commit)». يتطلب ضبط `GITHUB_TOKEN` و`GITHUB_REPOSITORY` في Netlify؛ يُحفظ الكتاب في نفس
المجلد عبر GitHub ويعيد Netlify بناء الفهرس تلقائيًا. يمكن أيضًا إخفاء/نشر/حذف الكتب وتحرير التصنيفات وترتيبها.

**الطريقة عبر CLI:** أرسل ملف الـ PDF في المحادثة وأنا أشرحه وأترجمه وأضيفه، أو استخدم الأوامر أدناه.

**بنفسك بالذكاء الاصطناعي** (ضع المفتاح في `.env.local` مثل `GEMINI_API_KEY=...`):
```
npx tsx scripts/library/cli.ts add lecture.pdf --id clutch --title "القابض" --subject "نقل الحركة" --category automotive --ai --translate ar --quiz 10
```
- `--resume` لإكمال كتاب انقطع، `--from/--to` لنطاق صفحات، `--icon` و`--color` لشكل الكتاب.
- بدون `--ai` يُنشأ هيكل الكتاب (نصوص الصفحات فقط) لتملأه لاحقًا بـ `merge`.

## أوامر أخرى
- `list` عرض الكتب · `remove <id>` حذف كتاب · `merge <id> patch.json` دمج شرح/ترجمة/اختبار جاهز · `extract file.pdf` عرض نص الصفحات · `index` إعادة بناء الفهرس.

## الرفوف (التصنيفات)
عدّل `public/library/categories.json` (id, title, subtitle) ثم ضع `categoryId` في الكتاب.

## الكتب النموذجية
الكتب الثلاثة (القابض، صندوق التروس، الفرامل) علامتها `"sample": true`. احذفها بـ `remove clutch-sample` وهكذا، بعد إضافة كتبك.

## النشر
`npm run build` ثم ارفع على Netlify كالمعتاد. ملفات الكتب ثابتة داخل `public/library`.
