-- ============================================================================
-- فَهِّمني — «نقاط فَهِّمني» (2026-12-17)
-- أربعة جداول + دوال ذرّية للتحقق ومنع التكرار والاستبدال.
-- شغّل الملف مرة واحدة في Supabase → SQL Editor (آمن للتكرار).
-- ============================================================================

-- 1) سجل النقاط المكتسبة: صف واحد لكل (مفتاح + ملف) مؤهّل.
create table if not exists public.point_earnings (
  id uuid primary key default gen_random_uuid(),
  key_id uuid not null references public.access_keys(id) on delete cascade,
  file_hash text not null,
  text_hash text not null,
  file_name text not null,
  page_count integer not null default 0,
  study_seconds integer not null,
  quiz_correct integer not null,
  quiz_total integer not null,
  points integer not null default 5 check (points > 0),
  created_at timestamptz not null default now()
);
create unique index if not exists point_earnings_key_file_uidx
  on public.point_earnings (key_id, file_hash);
create unique index if not exists point_earnings_key_text_uidx
  on public.point_earnings (key_id, text_hash);
create index if not exists point_earnings_key_created_idx
  on public.point_earnings (key_id, created_at desc);

-- 2) تقدّم الدراسة لكل (مفتاح + ملف): الوقت الفعّال يُحسب على الخادم بنبضات.
create table if not exists public.point_study (
  key_id uuid not null references public.access_keys(id) on delete cascade,
  file_hash text not null,
  text_hash text not null,
  file_name text not null,
  page_count integer not null default 0,
  active_seconds integer not null default 0 check (active_seconds >= 0 and active_seconds <= 900),
  last_heartbeat_at timestamptz not null default now(),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (key_id, file_hash)
);

-- 3) سجل الاستبدال: خدمات مجانية (7 أيام)، كود خصم 50%، أو شهر مجاني.
create table if not exists public.point_redemptions (
  id uuid primary key default gen_random_uuid(),
  key_id uuid not null references public.access_keys(id) on delete cascade,
  reward text not null check (reward in ('services2', 'discount50', 'month_free')),
  cost integer not null check (cost > 0),
  services text[],
  code text,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists point_redemptions_code_uidx
  on public.point_redemptions (code) where code is not null;
create index if not exists point_redemptions_key_created_idx
  on public.point_redemptions (key_id, created_at desc);
create index if not exists point_redemptions_key_pass_idx
  on public.point_redemptions (key_id, reward, expires_at desc);

-- 4) عدّاد استخدام الذكاء الاصطناعي لأصحاب «باقة الخدمتين» (حد عادل يومي).
create table if not exists public.pass_usage (
  key_id uuid not null references public.access_keys(id) on delete cascade,
  day date not null,
  ai_calls integer not null default 0,
  primary key (key_id, day)
);

alter table public.point_earnings enable row level security;
alter table public.point_study enable row level security;
alter table public.point_redemptions enable row level security;
alter table public.pass_usage enable row level security;

-- لا سياسات عامة: كل الوصول عبر الخادم (service_role) فقط.
revoke all on table public.point_earnings from anon, authenticated;
revoke all on table public.point_study from anon, authenticated;
revoke all on table public.point_redemptions from anon, authenticated;
revoke all on table public.pass_usage from anon, authenticated;
grant all on table public.point_earnings to service_role;
grant all on table public.point_study to service_role;
grant all on table public.point_redemptions to service_role;
grant all on table public.pass_usage to service_role;

-- ============================================================================
-- دالة: بدء/استئناف جلسة دراسة ملف
-- ترجع eligible=false إذا كان الملف سُجّل سابقًا أو وصل الطالب للحد اليومي.
-- ============================================================================
create or replace function public.start_point_study(
  p_key_id uuid,
  p_file_hash text,
  p_text_hash text,
  p_file_name text,
  p_page_count integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active integer;
  v_today integer;
  v_today_start timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext(p_key_id::text));

  if not exists (select 1 from public.access_keys where id = p_key_id and is_active = true) then
    return jsonb_build_object('ok', false, 'code', 'KEY_INACTIVE');
  end if;

  if exists (
    select 1 from public.point_earnings
    where key_id = p_key_id and (file_hash = p_file_hash or text_hash = p_text_hash)
  ) then
    return jsonb_build_object('ok', true, 'eligible', false, 'reason', 'already_earned');
  end if;

  v_today_start := date_trunc('day', now() at time zone 'Asia/Amman') at time zone 'Asia/Amman';
  select coalesce(sum(points), 0) into v_today
  from public.point_earnings
  where key_id = p_key_id and created_at >= v_today_start;

  if v_today >= 10 then
    return jsonb_build_object('ok', true, 'eligible', false, 'reason', 'daily_cap',
      'earnedToday', v_today, 'dailyCap', 10);
  end if;

  select active_seconds into v_active
  from public.point_study
  where key_id = p_key_id and file_hash = p_file_hash;

  if not found then
    insert into public.point_study
      (key_id, file_hash, text_hash, file_name, page_count, active_seconds, last_heartbeat_at, started_at, updated_at)
    values
      (p_key_id, p_file_hash, p_text_hash, p_file_name, p_page_count, 0, now(), now(), now());
    return jsonb_build_object('ok', true, 'eligible', true, 'activeSeconds', 0,
      'requiredSeconds', 900, 'earnedToday', v_today, 'dailyCap', 10);
  end if;

  -- استئناف: نُصفّر مرجع النبضة كي لا يُحسب وقت الغياب.
  update public.point_study
  set text_hash = p_text_hash, file_name = p_file_name, page_count = p_page_count,
      last_heartbeat_at = now(), updated_at = now()
  where key_id = p_key_id and file_hash = p_file_hash;

  return jsonb_build_object('ok', true, 'eligible', true, 'activeSeconds', v_active,
    'requiredSeconds', 900, 'earnedToday', v_today, 'dailyCap', 10);
end;
$$;

-- ============================================================================
-- دالة: نبضة دراسة (تُستدعى كل ~20 ثانية والمتصفح ظاهر).
-- تُحسب فقط الفجوة بين نبضتين ≤ 45 ثانية؛ أي غياب يُلغي الفجوة.
-- ============================================================================
create or replace function public.heartbeat_point_study(
  p_key_id uuid,
  p_file_hash text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active integer;
  v_last timestamptz;
  v_gap numeric;
  v_added integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_key_id::text));

  select active_seconds, last_heartbeat_at into v_active, v_last
  from public.point_study
  where key_id = p_key_id and file_hash = p_file_hash
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'SESSION_NOT_FOUND');
  end if;

  v_gap := extract(epoch from (now() - v_last));
  v_added := 0;

  if v_gap >= 0 and v_gap <= 45 then
    v_added := greatest(0, least(900 - v_active, floor(v_gap)::integer));
    v_active := least(900, v_active + v_added);
    update public.point_study
    set active_seconds = v_active, last_heartbeat_at = now(), updated_at = now()
    where key_id = p_key_id and file_hash = p_file_hash;
  else
    update public.point_study
    set last_heartbeat_at = now(), updated_at = now()
    where key_id = p_key_id and file_hash = p_file_hash;
  end if;

  return jsonb_build_object('ok', true, 'activeSeconds', v_active, 'added', v_added, 'requiredSeconds', 900);
end;
$$;

-- ============================================================================
-- دالة: المطالبة بنقاط الملف (اختيارية) — تتحقق من:
--   * عدم وجود نقاط سابقة لنفس البصمة أو نفس النص (حتى لو تغيّر الاسم)
--   * 15 دقيقة دراسة فعّالة محسوبة على الخادم
--   * اختبار من 5 أسئلة على الأقل ونجاح 60%
--   * الحد اليومي 10 نقاط (اختبار اليوم بتوقيت عمّان)
-- ============================================================================
create or replace function public.award_point_for_file(
  p_key_id uuid,
  p_file_hash text,
  p_quiz_correct integer,
  p_quiz_total integer
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active integer;
  v_text_hash text;
  v_file_name text;
  v_page_count integer;
  v_today integer;
  v_today_start timestamptz;
  v_balance integer;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext(p_key_id::text));

  if not exists (select 1 from public.access_keys where id = p_key_id and is_active = true) then
    return jsonb_build_object('ok', false, 'code', 'KEY_INACTIVE');
  end if;

  if exists (select 1 from public.point_earnings where key_id = p_key_id and file_hash = p_file_hash) then
    return jsonb_build_object('ok', false, 'code', 'ALREADY_EARNED');
  end if;

  select active_seconds, text_hash, file_name, page_count
  into v_active, v_text_hash, v_file_name, v_page_count
  from public.point_study
  where key_id = p_key_id and file_hash = p_file_hash;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_TRACKED');
  end if;

  if exists (select 1 from public.point_earnings where key_id = p_key_id and text_hash = v_text_hash) then
    return jsonb_build_object('ok', false, 'code', 'ALREADY_EARNED');
  end if;

  v_today_start := date_trunc('day', now() at time zone 'Asia/Amman') at time zone 'Asia/Amman';
  select coalesce(sum(points), 0) into v_today
  from public.point_earnings
  where key_id = p_key_id and created_at >= v_today_start;

  if v_today >= 10 then
    return jsonb_build_object('ok', false, 'code', 'DAILY_CAP', 'earnedToday', v_today, 'dailyCap', 10);
  end if;

  if v_active < 900 then
    return jsonb_build_object('ok', false, 'code', 'NOT_ENOUGH_STUDY',
      'activeSeconds', v_active, 'requiredSeconds', 900);
  end if;

  if p_quiz_correct is null or p_quiz_total is null or p_quiz_total < 5 or p_quiz_correct < 0 or p_quiz_correct > p_quiz_total then
    return jsonb_build_object('ok', false, 'code', 'EXAM_INVALID', 'minQuestions', 5);
  end if;

  if p_quiz_correct * 100 < 60 * p_quiz_total then
    return jsonb_build_object('ok', false, 'code', 'EXAM_FAILED',
      'quizCorrect', p_quiz_correct, 'quizTotal', p_quiz_total);
  end if;

  insert into public.point_earnings
    (key_id, file_hash, text_hash, file_name, page_count, study_seconds, quiz_correct, quiz_total, points)
  values
    (p_key_id, p_file_hash, v_text_hash, v_file_name, v_page_count, v_active, p_quiz_correct, p_quiz_total, 5)
  returning id into v_id;

  select coalesce(sum(points), 0) into v_balance
  from public.point_earnings where key_id = p_key_id;
  v_balance := v_balance - coalesce((select sum(cost) from public.point_redemptions where key_id = p_key_id), 0);

  return jsonb_build_object('ok', true, 'points', 5, 'balance', v_balance,
    'earnedToday', v_today + 5, 'dailyCap', 10, 'earningId', v_id, 'fileName', v_file_name);
end;
$$;

-- ============================================================================
-- دالة: استبدال النقاط (ذرّية بقفل استشاري لكل مفتاح).
-- ============================================================================
create or replace function public.redeem_fahimni_points(
  p_key_id uuid,
  p_reward text,
  p_services text[] default null,
  p_code text default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_earned integer;
  v_spent integer;
  v_balance integer;
  v_cost integer;
  v_services text[];
  v_expires timestamptz;
  v_key_expires timestamptz;
  v_id uuid;
  v_created timestamptz;
  v_out_expires timestamptz;
  v_out_services text[];
  v_out_code text;
  v_allowed constant text[] := array['explain','summary','translation','exam','chat'];
begin
  perform pg_advisory_xact_lock(hashtext(p_key_id::text));

  select expires_at into v_key_expires
  from public.access_keys
  where id = p_key_id and is_active = true;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'KEY_INACTIVE');
  end if;

  select coalesce(sum(points), 0) into v_earned from public.point_earnings where key_id = p_key_id;
  select coalesce(sum(cost), 0) into v_spent from public.point_redemptions where key_id = p_key_id;
  v_balance := v_earned - v_spent;

  if p_reward = 'services2' then
    v_cost := 50;
    if p_services is null or coalesce(array_length(p_services, 1), 0) <> 2 then
      return jsonb_build_object('ok', false, 'code', 'NEED_TWO_SERVICES');
    end if;
    select array_agg(distinct s order by s) into v_services from unnest(p_services) s;
    if coalesce(array_length(v_services, 1), 0) <> 2 or not (v_services <@ v_allowed) then
      return jsonb_build_object('ok', false, 'code', 'INVALID_SERVICES');
    end if;
    -- تبدأ الباقة بعد انتهاء الاشتراك الحالي (أو فورًا إن كان منتهيًا): 7 أيام كاملة.
    v_expires := greatest(coalesce(v_key_expires, now()), now()) + interval '7 days';
  elsif p_reward = 'discount50' then
    v_cost := 200;
    v_expires := now() + interval '30 days';
  elsif p_reward = 'month_free' then
    v_cost := 500;
  else
    return jsonb_build_object('ok', false, 'code', 'INVALID_REWARD');
  end if;

  if v_balance < v_cost then
    return jsonb_build_object('ok', false, 'code', 'INSUFFICIENT_POINTS', 'balance', v_balance, 'cost', v_cost);
  end if;

  if p_reward = 'month_free' then
    update public.access_keys
    set expires_at = greatest(coalesce(expires_at, now()), now()) + interval '30 days',
        is_active = true
    where id = p_key_id
    returning expires_at into v_key_expires;
  end if;

  insert into public.point_redemptions (key_id, reward, cost, services, code, expires_at)
  values (
    p_key_id, p_reward, v_cost,
    case when p_reward = 'services2' then v_services else null end,
    case when p_reward = 'discount50' then p_code else null end,
    v_expires
  )
  returning id, created_at, expires_at, services, code
  into v_id, v_created, v_out_expires, v_out_services, v_out_code;

  return jsonb_build_object(
    'ok', true,
    'balance', v_balance - v_cost,
    'redemption', jsonb_build_object(
      'id', v_id, 'reward', p_reward, 'cost', v_cost,
      'services', v_out_services, 'code', v_out_code,
      'expiresAt', v_out_expires, 'createdAt', v_created
    ),
    'keyExpiresAt', v_key_expires
  );
end;
$$;

-- ============================================================================
-- دالة: استهلاك حد الذكاء الاصطناعي اليومي لأصحاب باقة الخدمتين.
-- ============================================================================
create or replace function public.consume_pass_ai(
  p_key_id uuid,
  p_limit integer default 40
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day date := (now() at time zone 'Asia/Amman')::date;
  v_used integer;
begin
  insert into public.pass_usage (key_id, day, ai_calls)
  values (p_key_id, v_day, 1)
  on conflict (key_id, day) do update
    set ai_calls = public.pass_usage.ai_calls + 1
    where public.pass_usage.ai_calls < p_limit
  returning ai_calls into v_used;

  if v_used is null then
    select ai_calls into v_used from public.pass_usage where key_id = p_key_id and day = v_day;
    return jsonb_build_object('ok', false, 'code', 'PASS_DAILY_LIMIT', 'used', v_used, 'limit', p_limit);
  end if;

  return jsonb_build_object('ok', true, 'used', v_used, 'limit', p_limit);
end;
$$;

-- نفّذ الدوال بمفتاح الخادم فقط.
revoke all on function public.start_point_study(uuid, text, text, text, integer) from public, anon, authenticated;
revoke all on function public.heartbeat_point_study(uuid, text) from public, anon, authenticated;
revoke all on function public.award_point_for_file(uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.redeem_fahimni_points(uuid, text, text[], text) from public, anon, authenticated;
revoke all on function public.consume_pass_ai(uuid, integer) from public, anon, authenticated;
grant execute on function public.start_point_study(uuid, text, text, text, integer) to service_role;
grant execute on function public.heartbeat_point_study(uuid, text) to service_role;
grant execute on function public.award_point_for_file(uuid, text, integer, integer) to service_role;
grant execute on function public.redeem_fahimni_points(uuid, text, text[], text) to service_role;
grant execute on function public.consume_pass_ai(uuid, integer) to service_role;
