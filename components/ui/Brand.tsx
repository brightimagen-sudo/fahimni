import { cn } from "@/lib/utils";

interface BrandProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

/** Wordmark only: the name in Ruq'ah with a highlighter stroke under it. */
export function Brand({ size = "md", className }: BrandProps) {
  const text = size === "sm" ? "text-[1.6rem]" : size === "lg" ? "text-[2.4rem]" : "text-[2rem]";
  return (
    <span
      className={cn("font-display inline-block select-none font-bold leading-none text-white", text, className)}
    >
      <span className="hl">فَهِّمني</span>
    </span>
  );
}
