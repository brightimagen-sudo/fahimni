import { Brand } from "@/components/ui/Brand";
import { buttonStyles } from "@/lib/ui";

const NAV_LINKS = [
  { href: "#shelf", label: "مكتبة المواد" },
  { href: "#tools", label: "ماذا يفعل بملفك" },
  { href: "#faq", label: "أسئلة قبل أن تبدأ" },
];

export function SiteHeader() {
  return (
    <header className="no-print sticky top-0 z-40 border-b border-white/[0.12] bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <a href="#top" className="focus-ring rounded-md px-1" aria-label="فَهِّمني — أعلى الصفحة">
          <Brand size="sm" />
        </a>

        <nav className="hidden items-center gap-1 md:flex" aria-label="التنقل الرئيسي">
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
