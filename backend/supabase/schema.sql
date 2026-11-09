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
  kind        text not null check (kind in ('night', 'morning', 'now')),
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
