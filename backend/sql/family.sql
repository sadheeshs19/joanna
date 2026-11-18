-- Joanna Family: a family of signed-in people, each on their own phone, praying for each other.
-- Only the server (service role) reads and writes these tables; the app goes through the API.
-- Run once in Supabase → SQL Editor. Safe to run again.

create table if not exists families (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid references auth.users (id) on delete set null,
  invite_code text unique not null,
  created_at timestamptz not null default now()
);

-- One family per person.
create table if not exists family_members (
  family_id uuid not null references families (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  device_id text, -- the phone they last used, for "prayed for you" notifications
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id),
  unique (user_id)
);

-- How each person calls each other member ("for user_id, other_id is their Mother").
create table if not exists family_relations (
  family_id uuid not null references families (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  other_id uuid not null references auth.users (id) on delete cascade,
  relation text not null,
  primary key (user_id, other_id)
);

-- Nights each member finished their bedtime prayer.
create table if not exists family_prayers (
  family_id uuid not null references families (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  at timestamptz not null default now(),
  primary key (family_id, user_id, day)
);
create index if not exists family_prayers_day on family_prayers (family_id, day);

create table if not exists family_requests (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references families (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  author_name text not null default '',
  title text not null,
  details text,
  until date,
  status text not null default 'open' check (status in ('open', 'answered')),
  answered_note text,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists family_requests_family on family_requests (family_id, status);

-- Each night a member's prayer included a family request.
create table if not exists family_request_prayers (
  request_id uuid not null references family_requests (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  primary key (request_id, user_id, day)
);

alter table families enable row level security;
alter table family_members enable row level security;
alter table family_relations enable row level security;
alter table family_prayers enable row level security;
alter table family_requests enable row level security;
alter table family_request_prayers enable row level security;
