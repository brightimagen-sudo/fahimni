"use client";

import { MessageCircle, RefreshCw } from "lucide-react";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { isAccessBlockCode } from "@/lib/explainClient";
import { SITE_CONFIG } from "@/lib/siteConfig";
import { buttonStyles } from "@/lib/ui";
import { cn } from "@/lib/utils";

interface AccessBlockedNoticeProps {
  message: string;
  code?: string | null;
  title?: string;
  className?: string;
  onRetry?: () => void;
}

/**
 * رسالة موحّدة عند توقف الشرح: إن كان السبب من الاشتراك (انتهى/أُوقف/تجاوز الحد)
 * نعرض زر تجديد عبر واتساب بدل رسالة خطأ عامة.
 */
export function AccessBlockedNotice({
  message,
  code,
  title = "توقف الشرح",
  className,
  onRetry,
}: AccessBlockedNoticeProps) {
  if (!isAccessBlockCode(code)) {
    return (
      <InlineAlert tone="error" title={title} className={className}>
        {message}
      </InlineAlert>
    );
  }

  const waLink = `https://wa.me/${SITE_CONFIG.whatsappNumber}?text=${encodeURIComponent(
    "مرحبًا، أريد تجديد اشتراكي في موقع فَهِّمني",
  )}`;

  return (
    <div
      role="alert"
      className={cn(
        "rounded-xl border border-rose-400/30 bg-rose-500/[0.07] p-4 text-[14px] leading-7",
        className,
      )}
    >
      <p className="font-medium text-pen-dark">{title}</p>
      <p className="mt-1 text-slate-300">{message}</p>
      <p className="mt-1 text-[13px] text-slate-400">
        بعد التجديد أو تعديل الحد اضغط «إعادة المحاولة» لتكمل من حيث توقفت الصفحات.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href={waLink}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonStyles("gold", "sm")}
        >
          <MessageCircle className="h-3.5 w-3.5" />
          تجديد عبر واتساب
        </a>
        {onRetry ? (
          <button type="button" onClick={onRetry} className={buttonStyles("secondary", "sm")}>
            <RefreshCw className="h-3.5 w-3.5" />
            إعادة المحاولة
          </button>
        ) : null}
      </div>
    </div>
  );
}
