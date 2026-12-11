const FAQ_ITEMS = [
  {
    question: "هل يعمل مع الملفات الممسوحة ضوئيًا؟",
    answer:
      "لا. يحتاج فَهِّمني إلى نص قابل للتحديد داخل الـ PDF. إن كانت الصفحات صورًا فسنخبرك بذلك بوضوح. حوّل الملف أولًا بأداة OCR مثل Adobe Scan أو Google Drive ثم ارفع النسخة النصية. الصفحات التي فيها صور أو رسوم فقط تظهر ببطاقة تنبيه، ولا تُحذف.",
  },
  {
    question: "هل يُرفع ملفي إلى خادم؟",
    answer:
      "لا. المتصفح يستخرج النص من الـ PDF على جهازك. يُرسل نص كل صفحة فقط إلى مزوّد الذكاء الاصطناعي الذي اخترته ليشرحها أو يترجمها، ولا نخزّن المحاضرات ولا الملاحظات.",
  },
  {
    question: "أي مزوّد وأي مفتاح أستخدم؟",
    answer:
      "Google Gemini بمفتاح مجاني من AI Studio، أو أي خدمة متوافقة مع OpenAI مثل OpenRouter وGroq. تدخل مفتاحك في خانة «مفتاح API»، ويُحفظ في متصفحك فقط. المفاتيح المجانية لها حد طلبات في الدقيقة، فقد تبطؤ المحاضرات الطويلة قليلًا.",
  },
  {
    question: "هل الشرح لكل الصفحات حقًا؟",
    answer:
      "نعم. تُرسل كل صفحة في طلب مستقل مع نبذة عن المحاضرة ونهاية الصفحة السابقة وبداية التالية للسياق، فلا يُقصّ النص ولا تُدمج الصفحات. إن تعذّر شرح صفحة تبقى بطاقتها ظاهرة مع زر لإعادة المحاولة.",
  },
  {
    question: "هل أعتمد عليه وحده قبل الامتحان؟",
    answer:
      "لا. قد يخطئ الذكاء الاصطناعي أو يغفل تفصيلة. استخدمه لتفهم وتراجع، وارجع إلى المحاضرة الأصلية ومراجع المادة. لهذا يعرض كل شرح زرًا لإظهار نص الصفحة الأصلي.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-20 border-t border-white/[0.12]">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <h2 className="font-display text-balance text-[2rem] font-bold leading-[1.5] text-white sm:text-[2.5rem]">
          أسئلة قبل أن تبدأ
        </h2>

        <div className="mt-8 max-w-3xl divide-y divide-dashed divide-white/[0.2] border-y border-dashed border-white/[0.2]">
          {FAQ_ITEMS.map((item) => (
            <details key={item.question} className="group py-1">
              <summary className="focus-ring flex cursor-pointer list-none items-center justify-between gap-4 rounded-md py-4 text-[16px] font-medium text-white [&::-webkit-details-marker]:hidden">
                {item.question}
                <span
                  aria-hidden="true"
                  className="font-display text-[1.7rem] leading-none text-pen transition-transform duration-200 group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="pb-5 text-[15.5px] leading-8 text-slate-400">{item.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
