/**
 * معرّف تطبيق جوجل العام (OAuth Web Client ID) — مصمم للاستخدام في المتصفح وليس سرًا.
 * عنوان Supabase ومفتاح publishable يُقرآن على الخادم من متغيرات البيئة فقط (SUPABASE_URL / SUPABASE_ANON_KEY).
 */
export const GOOGLE_CLIENT_ID =
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
  "132054541352-r4q0gsj4l2nv5re5u2ppc1nu9fi26mau.apps.googleusercontent.com";
