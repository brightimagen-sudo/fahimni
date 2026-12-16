import type { Config } from "tailwindcss";

/**
 * "ورقة المراجعة" — a study-sheet palette: white paper on a cool desk, deep ink,
 * ballpoint blue for actions, highlighter yellow for what matters, teacher's red for the margin.
 *
 * The component set was first written against a dark theme, so a few Tailwind scales are
 * remapped here instead of rewriting every class: `white` is the ink colour (so `text-white`
 * and `border-white/10` read as ink on paper), `slate` runs dark→light, and the pale
 * "text-*-100" tints used for dark backgrounds become deep tones.
 */
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        white: "#111B34",
        sheet: "#FFFFFF",
        paper: "#EEF0F5",
        marker: { DEFAULT: "rgb(var(--mark) / <alpha-value>)", soft: "#FFF3A8" },
        // pen/tick/slate-600/700 مُغمّقة قليلًا لتحقيق تباين ≥ 4.5:1 على الورق الأبيض والرمادي.
        pen: { DEFAULT: "#C83226", dark: "#A8251C" },
        tick: { DEFAULT: "#157347", dark: "#146B42" },
        ink: {
          950: "#EEF0F5",
          900: "#F5F6FA",
          850: "#F8F9FC",
          800: "#FFFFFF",
          750: "#F7F8FB",
          700: "#ECEFF5",
          600: "#DDE2EC",
        },
        brand: {
          DEFAULT: "rgb(var(--brand) / <alpha-value>)",
          light: "#4658E6",
          soft: "#2433A8",
          dark: "#1B2A9A",
        },
        gold: {
          DEFAULT: "#E0A800",
          light: "#7A5200",
          dark: "#B45309",
        },
        slate: {
          50: "#0B1224",
          100: "#111B34",
          200: "#1B2745",
          300: "#2B3858",
          400: "#46526F",
          500: "#5A667F",
          600: "#55627B",
          700: "#5F6C84",
          800: "#CBD0DC",
          900: "#E3E6EE",
          950: "#F1F3F7",
        },
        amber: { 100: "#6B4700", 200: "#5A3B00" },
        emerald: { 50: "#0F5132", 100: "#0F5132", 200: "#0F5132", 300: "#146B42" },
        sky: { 100: "#1B2A9A", 200: "#1B2A9A", 300: "#2433A8", 400: "#2F43D8" },
        rose: { 100: "#7A1E17", 200: "#8F231A", 300: "#A8251C", 400: "#D6372B", 500: "#D6372B" },
        red: { 300: "#A8251C", 400: "#D6372B" },
        teal: { 400: "#4658E6", 500: "#2F43D8" },
      },
      fontFamily: {
        sans: ["var(--font-arabic)", "system-ui", "sans-serif"],
        arabic: ["var(--font-arabic)", "system-ui", "sans-serif"],
        latin: ["var(--font-arabic)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-arabic)", "serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        glow: "0 1px 0 rgba(17,27,52,0.04), 0 14px 30px -18px rgba(17,27,52,0.28)",
        "gold-glow": "0 1px 0 rgba(17,27,52,0.04), 0 14px 30px -18px rgba(176,122,0,0.35)",
        lift: "0 2px 0 rgba(17,27,52,0.05), 0 26px 50px -28px rgba(17,27,52,0.45)",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "200% 0" },
          "100%": { backgroundPosition: "-200% 0" },
        },
        "bounce-dot": {
          "0%, 80%, 100%": { transform: "translateY(0)", opacity: "0.45" },
          "40%": { transform: "translateY(-5px)", opacity: "1" },
        },
      },
      animation: {
        shimmer: "shimmer 2.4s linear infinite",
        "bounce-dot": "bounce-dot 1.2s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
