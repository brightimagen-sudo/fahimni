import { cn } from "@/lib/utils";

/** صورة الحساب (جوجل) أو الحرف الأول كبديل. */
export function FriendAvatar({
  name,
  picture,
  size = "md",
}: {
  name: string;
  picture: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const dimensions = size === "sm" ? "h-8 w-8 text-[12px]" : size === "lg" ? "h-12 w-12 text-[17px]" : "h-10 w-10 text-[14px]";
  if (picture) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={picture}
        alt=""
        referrerPolicy="no-referrer"
        className={cn("shrink-0 rounded-full border border-white/15 object-cover", dimensions)}
      />
    );
  }
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full border border-white/15 bg-brand/15 font-semibold text-brand-soft", dimensions)} aria-hidden="true">
      {name.trim().charAt(0) || "؟"}
    </span>
  );
}
