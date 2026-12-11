import { Brand } from "@/components/ui/Brand";

export function Footer() {
  return (
    <footer className="no-print border-t border-white/[0.12]">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Brand size="sm" />
        <p className="max-w-md text-[13.5px] leading-7 text-slate-500">
          أداة مساعدة للمذاكرة. راجع المحاضرة الأصلية قبل الامتحان، فقد يخطئ الذكاء الاصطناعي.
        </p>
      </div>
    </footer>
  );
}
