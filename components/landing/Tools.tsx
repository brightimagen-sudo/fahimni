const TOOLS = [
  {
    name: "الشرح",
    body: "بطاقة لكل صفحة: عنوان، خلاصة، شرح نقطة بنقطة، ومصطلحات بالإنجليزية. عدد البطاقات يساوي عدد صفحات الملف، فلا تضيع بين الصفحات.",
    note: "ملخص بسيط أو ملخص للمراجعة قبل الامتحان",
  },
  {
    name: "الترجمة",
    body: "ترجمة أمينة لكل صفحة بجانب نصها الأصلي، بنفس القوائم والجداول والمعادلات ودون تلخيص. إلى العربية أو الإنجليزية أو الفرنسية أو التركية أو الإسبانية أو الألمانية.",
    note: "تنسخها أو تنزّلها ملفًا",
  },
  {
    name: "الامتحان",
    body: "أسئلة اختيار من متعدد وصح وخطأ وإجابة قصيرة، موزعة على المحاضرة كلها. تجيب فتعرف نتيجتك فورًا مع تفسير ورقم الصفحة، أو تطبع الامتحان ومفتاح إجابته.",
    note: "تختار العدد والصعوبة والأنواع",
  },
];

export function Tools() {
  return (
    <section id="tools" className="scroll-mt-20 border-t border-white/[0.12]">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <h2 className="font-display max-w-2xl text-balance text-[2rem] font-bold leading-[1.5] text-white sm:text-[2.5rem]">
          ثلاث أدوات على الملف نفسه
        </h2>

        <div className="sheet ruled mt-8 overflow-hidden" style={{ "--margin": "0px" } as React.CSSProperties}>
          <dl>
            {TOOLS.map((tool) => (
              <div
                key={tool.name}
                className="grid gap-2 border-b border-dashed border-white/[0.2] px-5 py-6 last:border-b-0 sm:grid-cols-[9rem_minmax(0,1fr)_14rem] sm:items-baseline sm:gap-8 sm:px-8"
              >
                <dt className="font-display text-[1.9rem] font-bold leading-none text-brand-soft">
                  {tool.name}
                </dt>
                <dd className="text-[15.5px] leading-8 text-slate-300">{tool.body}</dd>
                <dd className="text-[13.5px] leading-7 text-slate-500 sm:text-end">{tool.note}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
