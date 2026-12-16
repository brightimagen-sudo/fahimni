-- ============================================================================
-- فَهِّمني — ترقية 2026-12-17: سجل أخطاء الخادم + سجل تذكيرات واتساب
-- شغّل هذا الملف مرة واحدة في Supabase → SQL Editor (آمن للتكرار: IF NOT EXISTS).
-- لا يعدّل أي جداول قائمة.
-- ============================================================================

-- 1) سجل أخطاء الخادم (يُكتب من مزوّد AI ومن الأخطاء غير المتوقعة).
create table if not exists public.error_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source text not null,
  code text,
  message text,
  status integer,
  provider text,
  model text
);

create index if not exists error_logs_created_at_idx on public.error_logs (created_at desc);
create index if not exists error_logs_code_idx on public.error_logs (code);

alter table public.error_logs enable row level security;

-- 2) سجل التذكيرات (لمنع تكرار الرسالة لنفس المفتاح ونفس الموعد).
--    key_id يشير إلى جدول access_keys القائم (uuid).
create table if not exists public.reminder_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  key_id uuid not null references public.access_keys(id) on delete cascade,
  kind text not null,        -- expiry_3d | expiry_1d | welcome
  channel text not null default 'whatsapp',
  anchor timestamptz not null, -- expires_at للتنبيه، created_at للترحيب
  status text not null default 'sent'
);

create unique index if not exists reminder_log_dedupe_idx
  on public.reminder_log (key_id, kind, anchor, channel);
create index if not exists reminder_log_created_at_idx on public.reminder_log (created_at desc);

alter table public.reminder_log enable row level security;

-- ملاحظة: مفاتيح الخادم (SUPABASE_SERVICE_ROLE_KEY) تتجاوز RLS، لذلك لا نحتاج سياسات
-- للـ anon. لا تُنشئ سياسة SELECT عامة لهذين الجدولين.

-- (اختياري) تنظيف سجل الأخطاء الأقدم من 30 يومًا — يمكن تشغيله يدويًا من SQL Editor:
-- delete from public.error_logs where created_at < now() - interval '30 days';
