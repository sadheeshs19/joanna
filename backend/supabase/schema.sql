-- Joanna database (its own Supabase project, separate from Already).
-- Run in the Supabase SQL editor once.

create table if not exists prayer_invites (
  token        text primary key,
  device_id    text not null,           -- the install that created it
  from_name    text not null default '',
  title        text,                    -- null = unspoken request
  details      text,
  visibility   text not null check (visibility in ('family', 'public')),
  circle_id    uuid,                    -- reserved for family circles (v1.1)
  status       text not null default 'open' check (status in ('open', 'answered', 'closed')),
  answered_note text,
  answered_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists prayer_invites_device on prayer_invites (device_id);

create table if not exists prayed_marks (
  id          bigint generated always as identity primary key,
  token       text not null references prayer_invites (token) on delete cascade,
  display_name text not null default '',
  ip_hash     text,                     -- light duplicate protection, never the raw IP
  prayed_at   timestamptz not null default now()
);
create index if not exists prayed_marks_token on prayed_marks (token);

create table if not exists prayer_audio (
  id          bigint generated always as identity primary key,
  device_id   text not null,
  kind        text not null check (kind in ('night', 'morning', 'now', 'sleep', 'kids')),
  audio_path  text,
  created_at  timestamptz not null default now()
);

-- Only the backend (service role) reads and writes these tables.
alter table prayer_invites enable row level security;
alter table prayed_marks enable row level security;
alter table prayer_audio enable row level security;

-- Storage: create a PUBLIC bucket named "prayers" for generated audio.
insert into storage.buckets (id, name, public) values ('prayers', 'prayers', true)
on conflict (id) do nothing;

-- ---- Accounts (Sign in with Apple / Google) -------------------------------
-- One row per signed-in person: their profile (name, family, intentions) and prayer journal.
create table if not exists public.user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  profile jsonb not null default '{}'::jsonb,
  requests jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_data enable row level security;

drop policy if exists "read own data" on public.user_data;
create policy "read own data" on public.user_data for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "insert own data" on public.user_data;
create policy "insert own data" on public.user_data for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "update own data" on public.user_data;
create policy "update own data" on public.user_data for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ---- "Someone prayed for you" notifications --------------------------------
create table if not exists push_tokens (
  device_id  text not null,
  token      text not null,
  updated_at timestamptz not null default now(),
  primary key (device_id)
);
alter table push_tokens enable row level security;
alter table prayer_invites add column if not exists last_notified_at timestamptz;

-- ---- Saved prayers (instant replay, cost limits) ---------------------------
alter table prayer_audio add column if not exists script text;
alter table prayer_audio add column if not exists context_hash text;
alter table prayer_audio add column if not exists crisis boolean not null default false;
alter table prayer_audio add column if not exists voice text;
create index if not exists prayer_audio_device_kind on prayer_audio (device_id, kind, created_at desc);
create index if not exists prayer_audio_voice on prayer_audio (voice, created_at desc);
