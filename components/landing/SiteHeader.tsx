import { Brand } from "@/components/ui/Brand";
import { buttonStyles } from "@/lib/ui";

const NAV_LINKS = [
  { href: "#top", label: "مواد الجامعات" },
  { href: "#shelf", label: "مكتبة المواد" },
  { href: "#assistant", label: "المساعد الذكي" },
  { href: "#faq", label: "أسئلة قبل أن تبدأ" },
];

export function SiteHeader() {
  return (
    <header className="no-print sticky top-0 z-40 border-b border-white/[0.12] bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center py-2 justify-between gap-4 px-4 sm:px-6">
        <a href="#top" className="focus-ring rounded-md px-1" aria-label="فَهِّمني — أعلى الصفحة">
          <Brand size="sm" />
        </a>

        <nav className="order-last flex w-full gap-1 overflow-x-auto whitespace-nowrap md:order-none md:w-auto" aria-label="التنقل الرئيسي">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="focus-ring rounded-md px-3 py-2 text-[14px] text-slate-400 transition-colors hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <a href="#uploader" className={buttonStyles("primary", "sm")}>
          ارفع محاضرة
        </a>
      </div>
    </header>
  );
}
