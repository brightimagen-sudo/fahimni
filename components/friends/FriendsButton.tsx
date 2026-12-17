"use client";

import { Users } from "lucide-react";
import { useFriends } from "./FriendsProvider";
import { cn } from "@/lib/utils";

/** زر «أصدقائي»: يفتح القائمة، وإذا في طلبات جديدة تظهر شارة بعددها. */
export function FriendsButton({ className }: { className?: string }) {
  const { data, open } = useFriends();
  const pending = data?.incoming.length ?? 0;
  const studying = data?.friends.filter((friend) => friend.status === "studying").length ?? 0;
  return (
    <button
      type="button"
      onClick={open}
      aria-label={pending > 0 ? `الأصدقاء — عندك ${pending} طلب صداقة جديد` : "الأصدقاء"}
      title="الأصدقاء"
      className={cn(
        "focus-ring relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-2.5 text-[13.5px] font-medium text-slate-300 transition-colors hover:border-white/30 hover:text-white",
        className,
      )}
    >
      <Users className="h-4 w-4" aria-hidden="true" />
      <span className="hidden md:inline">أصدقائي</span>
      {pending > 0 ? (
        <span className="absolute -end-1.5 -top-1.5 grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-pen px-1 text-[11px] font-bold text-[#1a1020]">
          {pending}
        </span>
      ) : studying > 0 ? (
        <span className="h-2 w-2 rounded-full bg-tick" aria-hidden="true" />
      ) : null}
    </button>
  );
}
