-- ============================================================================
-- فَهِّمني — دخول جوجل + ربط المفتاح بالحساب والجهاز + الأصدقاء (2026-12-17)
-- آمن للتكرار. شغّله مرة واحدة في Supabase → SQL Editor.
-- ملاحظة: رسائل «الشات المؤقت» لا تُخزَّن في أي جدول — Broadcast فقط في Realtime.
-- ============================================================================

create table if not exists public.google_accounts (
  id uuid primary key default gen_random_uuid(),
  google_sub text not null unique,
  email text not null unique,
  name text not null default '',
  picture text,
  last_seen_at timestamptz,
  studying boolean not null default false,
  created_at timestamptz not null default now(),
  last_login_at timestamptz not null default now()
);

-- جلسات الدخول: نخزّن هاش التوكن فقط؛ التوكن نفسه في كوكي HttpOnly.
create table if not exists public.google_sessions (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  google_account_id uuid not null references public.google_accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists google_sessions_account_idx on public.google_sessions (google_account_id);

create table if not exists public.key_google_bindings (
  key_id uuid primary key references public.access_keys(id) on delete cascade,
  google_account_id uuid not null references public.google_accounts(id) on delete cascade,
  device_hash text not null,
  bound_at timestamptz not null default now(),
  last_used_at timestamptz not null default now()
);
create index if not exists key_google_bindings_account_idx
  on public.key_google_bindings (google_account_id);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_low uuid not null references public.google_accounts(id) on delete cascade,
  user_high uuid not null references public.google_accounts(id) on delete cascade,
  requested_by uuid not null references public.google_accounts(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  channel_key uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (user_low, user_high),
  check (user_low <> user_high)
);
create index if not exists friendships_high_idx on public.friendships (user_high);
create unique index if not exists friendships_channel_uidx on public.friendships (channel_key);

-- ربط التجربة بحساب جوجل كمان: ما في تجربة ثانية لنفس الحساب.
alter table public.trial_claims add column if not exists google_account_id uuid references public.google_accounts(id) on delete set null;
create unique index if not exists trial_claims_google_uidx
  on public.trial_claims (google_account_id) where google_account_id is not null;

alter table public.google_accounts enable row level security;
alter table public.google_sessions enable row level security;
alter table public.key_google_bindings enable row level security;
alter table public.friendships enable row level security;

revoke all on table public.google_accounts from anon, authenticated;
revoke all on table public.google_sessions from anon, authenticated;
revoke all on table public.key_google_bindings from anon, authenticated;
revoke all on table public.friendships from anon, authenticated;
grant all on table public.google_accounts to service_role;
grant all on table public.google_sessions to service_role;
grant all on table public.key_google_bindings to service_role;
grant all on table public.friendships to service_role;
