-- ============================================================================
-- فَهِّمني — التجربة المجانية (2026-12-17)
-- جدول واحد جديد فقط: trial_claims — يمنع تكرار التجربة من نفس الجهاز.
-- شغّله مرة واحدة في Supabase → SQL Editor (آمن للتكرار).
-- ============================================================================

create table if not exists public.trial_claims (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  -- هاش معرّف الجهاز (لا نحفظ المعرّف الخام) — فريد: تجربة واحدة لكل جهاز.
  device_hash text not null unique,
  -- هاش عنوان الشبكة (للحد اليومي من عدد التجارب الجديدة).
  ip_hash text,
  -- مفتاح access_keys الذي أنشأته التجربة (إن حُذف المفتاح يبقى قيد التجربة).
  access_key_id uuid references public.access_keys(id) on delete set null
);

create index if not exists trial_claims_ip_idx
  on public.trial_claims (ip_hash, created_at desc);
create index if not exists trial_claims_created_at_idx
  on public.trial_claims (created_at desc);

alter table public.trial_claims enable row level security;

-- لا سياسات عامة: الوصول فقط عبر الخادم بمفتاح service_role.
-- (التجربة الفعلية تُنشئ صفًا في access_keys بصلاحية 24 ساعة وحد 40 طلبًا يوميًا.)

-- ملاحظة: يمكن حذف صفوف التجارب القديمة يدويًا بعد مدة إن أردت (اختياري):
-- delete from public.trial_claims where created_at < now() - interval '90 days';
