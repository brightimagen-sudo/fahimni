"use client";

import { useEffect, useRef } from "react";
import { GOOGLE_CLIENT_ID } from "@/lib/socialPublic";

interface GoogleGoogle {
  accounts?: {
    id?: {
      initialize: (config: Record<string, unknown>) => void;
      renderButton: (element: HTMLElement, options: Record<string, unknown>) => void;
    };
  };
}

/** زر «تسجيل الدخول بجوجل» الرسمي (Google Identity Services — ID Token). */
export function GoogleSignInButton({
  onCredential,
  text = "signin_with",
  disabled = false,
}: {
  onCredential: (credential: string) => void;
  text?: "signin_with" | "signup_with" | "continue_with" | "signin";
  disabled?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;

  useEffect(() => {
    let cancelled = false;
    const g = (window as unknown as { google?: GoogleGoogle }).google;

    const render = () => {
      if (cancelled || !containerRef.current) return;
      const api = (window as unknown as { google?: GoogleGoogle }).google?.accounts?.id;
      if (!api) return;
      api.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response: { credential?: string }) => {
          if (response?.credential) callbackRef.current(response.credential);
        },
        ux_mode: "popup",
        auto_select: false,
        cancel_on_tap_outside: true,
      });
      containerRef.current.innerHTML = "";
      api.renderButton(containerRef.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        shape: "pill",
        text,
        locale: "ar",
        click_listener: undefined,
      });
    };

    if (g?.accounts?.id) {
      render();
      return;
    }

    let script = document.querySelector('script[data-fahimni-gsi="1"]') as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.dataset.fahimniGsi = "1";
      document.head.appendChild(script);
    }
    if (script.dataset.loaded === "1" || (window as unknown as { google?: GoogleGoogle }).google?.accounts?.id) {
      render();
      return;
    }
    const onLoad = () => {
      if (script) script.dataset.loaded = "1";
      render();
    };
    script.addEventListener("load", onLoad);
    const timer = window.setInterval(() => {
      if ((window as unknown as { google?: GoogleGoogle }).google?.accounts?.id) {
        window.clearInterval(timer);
        onLoad();
      }
    }, 300);
    return () => {
      cancelled = true;
      script?.removeEventListener("load", onLoad);
      window.clearInterval(timer);
    };
  }, [text]);

  return (
    <div
      ref={containerRef}
      aria-label="تسجيل الدخول بحساب جوجل"
      className={disabled ? "pointer-events-none inline-flex min-h-[44px] items-center opacity-60" : "inline-flex min-h-[44px] items-center"}
    />
  );
}
