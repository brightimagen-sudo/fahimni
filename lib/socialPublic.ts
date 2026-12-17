/**
 * إعدادات عامة (غير سرية) لتسجيل الدخول بجوجل ولـRealtime.
 * Client ID ومفتاح publishable مصممان للاستخدام في المتصفح.
 */
export const GOOGLE_CLIENT_ID =
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
  "132054541352-r4q0gsj4l2nv5re5u2ppc1nu9fi26mau.apps.googleusercontent.com";

export const PUBLIC_SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://yofbxtiahwbyrddifflv.supabase.co";

export const PUBLIC_SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_gQqTY5oFcm9N0cxsYc7XSQ_YkHnr2Uh";
