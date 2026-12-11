/**
 * The hero's demonstration: one English slide with the Arabic margin notes the product writes
 * for it. One highlighter stroke draws itself on load; everything else is still.
 */
const ROWS: Array<{
  en: React.ReactNode;
  ar: React.ReactNode;
}> = [
  {
    en: (
      <>
        Double-membrane organelle; the inner membrane folds into <u className="decoration-brand/50 decoration-2 underline-offset-4">cristae</u>.
      </>
    ),
    ar: (
      <>
        غشاؤها مزدوج، والداخلي مطويّ على شكل أعراف <span className="inline-term">Cristae</span> ليزيد مساحة العمل.
      </>
    ),
  },
  {
    en: (
      <>
        Site of oxidative phosphorylation, which produces{" "}
        <u className="decoration-brand/50 decoration-2 underline-offset-4">ATP</u>.
      </>
    ),
    ar: (
      <>
        <span className="hl-draw">هنا تُصنع طاقة الخلية</span>: الفسفرة التأكسدية{" "}
        <span className="inline-term">Oxidative phosphorylation</span> تنتج <span className="inline-term">ATP</span>.
      </>
    ),
  },
  {
    en: (
      <>
        Has its own circular DNA (<u className="decoration-brand/50 decoration-2 underline-offset-4">mtDNA</u>).
      </>
    ),
    ar: (
      <>
        لها <span className="inline-term">DNA</span> دائري خاص بها <span className="inline-term">mtDNA</span>، مستقل عن نواة الخلية.
      </>
    ),
  },
];

export function AnnotatedSlide() {
  return (
    <figure
      className="sheet ruled overflow-hidden"
      style={{ "--margin": "2.9rem" } as React.CSSProperties}
      aria-label="مثال: شريحة إنجليزية وبجانبها ملاحظات عربية"
    >
      <div className="flex items-center justify-between border-b border-white/[0.1] ps-[3.4rem] pe-5 py-3 text-[13px] text-slate-500">
        <span dir="ltr" className="font-medium text-slate-300">
          Cell Biology · Lecture 4
        </span>
        <span>الصفحة 14 من 38</span>
      </div>

      <div className="absolute start-0 top-[3.1rem] grid w-[2.9rem] place-items-center">
        <span className="font-display text-[1.6rem] font-bold leading-none text-pen">14</span>
      </div>

      <div className="ps-[3.6rem] pe-5 pb-6 pt-5">
        <h3 dir="ltr" className="text-start text-[1.35rem] font-semibold leading-snug text-slate-100">
          Mitochondria: the powerhouse
        </h3>

        <ul className="mt-5 space-y-5">
          {ROWS.map((row, index) => (
            <li key={index} className="grid gap-2 sm:grid-cols-2 sm:gap-6">
              <p dir="ltr" className="text-start text-[14px] leading-7 text-slate-300">
                {row.en}
              </p>
              <p className="font-display text-[1.12rem] leading-9 text-brand-soft sm:border-s sm:border-white/[0.14] sm:ps-5">
                {row.ar}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}
