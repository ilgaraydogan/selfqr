-- =====================================================================
-- selfqr — database setup
-- Paste this whole file into the Neon Console SQL Editor and click "Run".
-- Safe to run again: it only creates what is missing.
--
-- Bu dosyanın tamamını Neon Console > SQL Editor'a yapıştırıp "Run"a basın.
-- Tekrar çalıştırmak güvenlidir; sadece eksik olanları oluşturur.
-- =====================================================================

-- Neon creates the `anonymous` and `authenticated` roles and the
-- auth.user_id() function when you enable the Data API with Neon Auth.
-- Neon, Data API'yi Neon Auth ile açtığınızda `anonymous` ve
-- `authenticated` rollerini ve auth.user_id() fonksiyonunu oluşturur.

-- Stop early with a clear message if the Data API is not enabled yet.
-- Data API henüz açılmadıysa anlaşılır bir mesajla dur.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anonymous')
     or not exists (select 1 from pg_roles where rolname = 'authenticated')
     or to_regprocedure('auth.user_id()') is null then
    raise exception using
      message = 'selfqr: Data API is not enabled yet / Data API henuz acik degil',
      hint    = 'Neon Console > Postgres database > Data API > tick "Use Neon Auth" > Enable Data API. Then run this file again.';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Owner: the first account that signs in to the panel claims the install.
-- Sahip: panele ilk giriş yapan hesap kurulumun sahibi olur.
-- ---------------------------------------------------------------------
create table if not exists public.selfqr_owner (
  singleton  boolean primary key default true check (singleton),
  user_id    text not null,
  claimed_at timestamptz not null default now()
);

create table if not exists public.selfqr_settings (
  singleton     boolean primary key default true check (singleton),
  logo_data_url text,                         -- small PNG/JPEG data URL shown in the middle of QR codes
  fg_color      text not null default '#111111',
  bg_color      text not null default '#ffffff',
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- QR codes
-- ---------------------------------------------------------------------
create table if not exists public.qr_codes (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique
                  default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  name            text not null,
  type            text not null check (type in ('text', 'url', 'vcard', 'meeting', 'appstore')),
  payload         jsonb not null default '{}'::jsonb,
  use_logo        boolean not null default true,
  max_uses        integer check (max_uses is null or max_uses > 0),
  expires_at      timestamptz,
  is_active       boolean not null default true,
  scan_count      integer not null default 0,
  last_scanned_at timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists qr_codes_created_at_idx on public.qr_codes (created_at desc);

create or replace function public.selfqr_touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists qr_codes_touch on public.qr_codes;
create trigger qr_codes_touch before update on public.qr_codes
  for each row execute function public.selfqr_touch_updated_at();

-- ---------------------------------------------------------------------
-- Helper: is the signed-in user the owner?
-- ---------------------------------------------------------------------
create or replace function public.selfqr_is_owner()
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.selfqr_owner
    where user_id = auth.user_id()
  );
$$;

-- Claim the install (only works while nobody owns it). Returns the status.
-- Kurulumu sahiplen (sadece henüz sahibi yoksa çalışır).
create or replace function public.selfqr_claim_owner()
returns text
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  uid text := auth.user_id();
begin
  if uid is null then
    return 'not_signed_in';
  end if;
  insert into public.selfqr_owner (user_id) values (uid)
    on conflict (singleton) do nothing;
  if exists (select 1 from public.selfqr_owner where user_id = uid) then
    return 'owner';
  end if;
  return 'not_owner';
end $$;

-- ---------------------------------------------------------------------
-- Public resolver, called when someone scans a QR code (no login).
-- Checks active / expiry / limit, counts the scan, returns the content.
-- Herkese açık çözümleyici: QR okutulunca giriş olmadan çağrılır.
-- ---------------------------------------------------------------------
create or replace function public.selfqr_resolve(p_code text)
returns jsonb
language plpgsql volatile security definer
set search_path = public, pg_temp
as $$
declare
  r public.qr_codes%rowtype;
begin
  select * into r from public.qr_codes where code = p_code for update;

  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if not r.is_active then
    return jsonb_build_object('status', 'inactive');
  end if;
  if r.expires_at is not null and r.expires_at <= now() then
    return jsonb_build_object('status', 'expired');
  end if;
  if r.max_uses is not null and r.scan_count >= r.max_uses then
    return jsonb_build_object('status', 'limit_reached');
  end if;

  update public.qr_codes
     set scan_count = scan_count + 1,
         last_scanned_at = now()
   where id = r.id;

  return jsonb_build_object(
    'status',  'ok',
    'name',    r.name,
    'type',    r.type,
    'payload', r.payload
  );
end $$;

-- ---------------------------------------------------------------------
-- Row-Level Security: only the owner can read or change anything.
-- Satır güvenliği: her şeyi sadece sahip görebilir ve değiştirebilir.
-- ---------------------------------------------------------------------
alter table public.qr_codes        enable row level security;
alter table public.selfqr_settings enable row level security;
alter table public.selfqr_owner    enable row level security;

drop policy if exists qr_codes_owner_all on public.qr_codes;
create policy qr_codes_owner_all on public.qr_codes
  for all to authenticated
  using (public.selfqr_is_owner())
  with check (public.selfqr_is_owner());

drop policy if exists settings_owner_all on public.selfqr_settings;
create policy settings_owner_all on public.selfqr_settings
  for all to authenticated
  using (public.selfqr_is_owner())
  with check (public.selfqr_is_owner());

drop policy if exists owner_read_self on public.selfqr_owner;
create policy owner_read_self on public.selfqr_owner
  for select to authenticated
  using (user_id = auth.user_id());

-- ---------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------
grant usage on schema public to anonymous, authenticated;

revoke all on public.qr_codes, public.selfqr_settings, public.selfqr_owner from public;
revoke all on public.qr_codes, public.selfqr_settings, public.selfqr_owner from anonymous;

grant select, insert, update, delete on public.qr_codes        to authenticated;
grant select, insert, update, delete on public.selfqr_settings to authenticated;
grant select                         on public.selfqr_owner    to authenticated;

revoke all on function public.selfqr_resolve(text)   from public;
revoke all on function public.selfqr_claim_owner()   from public;
revoke all on function public.selfqr_is_owner()      from public;

grant execute on function public.selfqr_resolve(text) to anonymous, authenticated;
grant execute on function public.selfqr_claim_owner() to authenticated;
grant execute on function public.selfqr_is_owner()    to authenticated;

-- Done. / Bitti.
