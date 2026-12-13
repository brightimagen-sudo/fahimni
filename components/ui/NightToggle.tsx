"use client";
import { useEffect, useState } from "react";

export function NightToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    try { setDark(localStorage.getItem("fahimni-night") === "1"); } catch {}
  }, []);
  useEffect(() => { document.documentElement.classList.toggle("night", dark); }, [dark]);
  return (
    <button type="button" aria-pressed={dark}
      onClick={() => { setDark(!dark); try { localStorage.setItem("fahimni-night", dark ? "0" : "1"); } catch {} }}
      className="focus-ring fixed bottom-24 left-3 z-50 rounded-full border border-white/20 bg-sheet px-4 py-2 text-sm font-medium text-white shadow-lift">
      {dark ? "☀️ نهاري" : "🌙 ليلي"}
    </button>
  );
}
