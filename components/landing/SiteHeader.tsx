"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { GraduationCap, History, LibraryBig, UploadCloud, type LucideIcon } from "lucide-react";
import { Brand } from "@/components/ui/Brand";
import { PointsButton } from "@/components/points/PointsButton";
import { FriendsButton } from "@/components/friends/FriendsButton";
import { buttonStyles } from "@/lib/ui";
import { cn } from "@/lib/utils";

interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
}

/** Each item is something a student comes here to do. The id is the section it jumps to. */
const NAV_ITEMS: NavItem[] = [
  { id: "uploader", label: "ارفع محاضرة", icon: UploadCloud },
  { id: "materials", label: "كتب جامعتك", icon: GraduationCap },
  { id: "shelf", label: "رف الكتب", icon: LibraryBig },
  { id: "library", label: "محاضراتي", icon: History },
];

const FIRST_ID = NAV_ITEMS[0].id;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Tracks which section is under the reading line and which sections exist right now.
 * "محاضراتي" only exists once the student has saved a lecture, so its item appears then.
 */
function useSectionSpy() {
  const [present, setPresent] = useState<string[]>(() => NAV_ITEMS.map((item) => item.id).filter((id) => id !== "library"));
  const [active, setActive] = useState(FIRST_ID);
  const lockUntil = useRef(0);

  const measure = useCallback(() => {
    const found = NAV_ITEMS.filter((item) => document.getElementById(item.id));
    const ids = found.map((item) => item.id);
    setPresent((prev) => (prev.length === ids.length && prev.every((id, i) => id === ids[i]) ? prev : ids));

    if (Date.now() < lockUntil.current || found.length === 0) return;

    const line = window.innerHeight * 0.35;
    let current = found[0].id;
    for (const item of found) {
      const el = document.getElementById(item.id);
      if (el && el.getBoundingClientRect().top <= line) current = item.id;
    }
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    if (atBottom) current = found[found.length - 1].id;
    setActive(current);
  }, []);

  useEffect(() => {
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };

    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [measure]);

  const jumpTo = useCallback(
    (id: string) => {
      const el = document.getElementById(id);
      if (!el) return;
      setActive(id);
      lockUntil.current = Date.now() + 900;
      el.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
      window.setTimeout(measure, 950);
    },
    [measure],
  );

  return { present, active, jumpTo };
}

interface BarProps {
  items: NavItem[];
  active: string;
  onJump: (id: string) => void;
}

function TopNav({ items, active, onJump }: BarProps) {
  return (
    <nav aria-label="أقسام الصفحة" className="hidden md:block">
      <ul className="flex items-center gap-1 rounded-lg border border-white/[0.12] bg-sheet p-1">
        {items.map((item) => {
          const selected = item.id === active;
          const Icon = item.icon;
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                aria-current={selected ? "location" : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  onJump(item.id);
                }}
                className={cn(
                  "focus-ring relative flex h-9 items-center gap-2 rounded-md px-3.5 text-[14px] font-medium transition-colors",
                  selected ? "text-[#FFFFFF]" : "text-slate-400 hover:text-white",
                )}
              >
                {selected ? (
                  <motion.span
                    layoutId="nav-pill-top"
                    className="absolute inset-0 rounded-md bg-brand"
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  />
                ) : null}
                <Icon className="relative h-4 w-4" aria-hidden="true" />
                <span className="relative">{item.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function BottomNav({ items, active, onJump }: BarProps) {
  return (
    <nav
      aria-label="أقسام الصفحة"
      className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.14] bg-sheet/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto flex max-w-md">
        {items.map((item) => {
          const selected = item.id === active;
          const Icon = item.icon;
          return (
            <li key={item.id} className="min-w-0 flex-1">
              <a
                href={`#${item.id}`}
                aria-current={selected ? "location" : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  onJump(item.id);
                }}
                className={cn(
                  "focus-ring relative flex h-16 flex-col items-center justify-center gap-1 text-[12.5px] font-medium transition-colors",
                  selected ? "text-brand" : "text-slate-500",
                )}
              >
                {selected ? (
                  <motion.span
                    layoutId="nav-pill-bottom"
                    className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-brand"
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  />
                ) : null}
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="max-w-full truncate px-1">{item.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function SiteHeader() {
  const { present, active, jumpTo } = useSectionSpy();
  const items = NAV_ITEMS.filter((item) => present.includes(item.id));
  const awayFromUpload = active !== FIRST_ID;

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-white/[0.12] bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <a
              href="#uploader"
              onClick={(event) => {
                event.preventDefault();
                window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
              }}
              className="focus-ring rounded-md px-1"
              aria-label="فَهِّمني، أعلى الصفحة"
            >
              <Brand size="sm" />
            </a>
            <TopNav items={items} active={active} onJump={jumpTo} />
          </div>

          <div className="flex items-center gap-2">
            <FriendsButton />
            <PointsButton />
            <AnimatePresence initial={false}>
              {awayFromUpload ? (
                <motion.a
                  key="upload-cta"
                  href="#uploader"
                  onClick={(event) => {
                    event.preventDefault();
                    jumpTo(FIRST_ID);
                  }}
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className={buttonStyles("primary", "sm")}
                >
                  <UploadCloud className="h-4 w-4" aria-hidden="true" />
                  ارفع محاضرة
                </motion.a>
              ) : null}
            </AnimatePresence>
          </div>
        </div>
      </header>
      <BottomNav items={items} active={active} onJump={jumpTo} />
    </>
  );
}
