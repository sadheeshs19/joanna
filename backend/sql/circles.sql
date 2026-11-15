-- Prayer circles: ready-made ("official") circles and private circles people create and share by link.
-- Only the server (service role) reads and writes these tables; the app goes through the API.

create table if not exists circles (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('official', 'private')),
  slug text unique,
  title text not null,
  description text not null default '',
  icon text not null default 'heart',
  owner_id uuid references auth.users (id) on delete cascade,
  owner_name text,
  invite_code text unique,
  verse_ref text,
  verse_text text,
  update_text text,
  update_at timestamptz,
  sort int not null default 100,
  active_from text, -- MM-DD, for seasonal circles
  active_to text,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists circle_members (
  circle_id uuid not null references circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '',
  joined_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);
create index if not exists circle_members_user on circle_members (user_id);

create table if not exists circle_prayers (
  circle_id uuid not null references circles (id) on delete cascade,
  device_id text not null,
  day date not null,
  primary key (circle_id, device_id, day)
);
create index if not exists circle_prayers_day on circle_prayers (circle_id, day);

create table if not exists circle_comments (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  author_name text not null,
  body text not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists circle_comments_circle on circle_comments (circle_id, created_at desc);

create table if not exists comment_amens (
  comment_id uuid not null references circle_comments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (comment_id, user_id)
);

create table if not exists circle_reports (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid references circles (id) on delete cascade,
  comment_id uuid references circle_comments (id) on delete cascade,
  reporter_id uuid,
  reporter_device text,
  reason text not null default '',
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists user_blocks (
  user_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, blocked_id)
);

create table if not exists banned_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reason text,
  created_at timestamptz not null default now()
);

alter table circles enable row level security;
alter table circle_members enable row level security;
alter table circle_prayers enable row level security;
alter table circle_comments enable row level security;
alter table comment_amens enable row level security;
alter table circle_reports enable row level security;
alter table user_blocks enable row level security;
alter table banned_users enable row level security;

-- How many prayed tonight and this week, per circle.
create or replace function circle_counts(p_day date, p_ids uuid[])
returns table (circle_id uuid, tonight bigint, week bigint)
language sql stable as $$
  select cp.circle_id,
         count(*) filter (where cp.day = p_day),
         count(*)
  from circle_prayers cp
  where cp.circle_id = any (p_ids) and cp.day > p_day - 7 and cp.day <= p_day
  group by cp.circle_id
$$;

create or replace function circle_member_counts(p_ids uuid[])
returns table (circle_id uuid, members bigint)
language sql stable as $$
  select cm.circle_id, count(*) from circle_members cm where cm.circle_id = any (p_ids) group by cm.circle_id
$$;

revoke execute on function circle_counts(date, uuid[]) from public, anon, authenticated;
revoke execute on function circle_member_counts(uuid[]) from public, anon, authenticated;

-- Announcements sent once to every phone (admin page).
create table if not exists broadcasts (
  id text primary key,
  recipients int not null default 0,
  sent_at timestamptz not null default now()
);
alter table broadcasts enable row level security;

-- Tonight's spoken prayer for each circle, shared by everyone in it.
create table if not exists circle_prayer_audio (
  circle_id uuid not null references circles (id) on delete cascade,
  day date not null,
  version text not null,
  audio_path text not null,
  script text not null,
  created_at timestamptz not null default now(),
  primary key (circle_id, day, version)
);
alter table circle_prayer_audio enable row level security;

-- Prayer requests in circles: someone asks, others pray.
create table if not exists circle_requests (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  device_id text,
  author_name text not null,
  anonymous boolean not null default false,
  body text not null,
  answered boolean not null default false,
  answer_note text,
  answered_at timestamptz,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists circle_requests_circle on circle_requests (circle_id, created_at desc);
create index if not exists circle_requests_user on circle_requests (user_id);

create table if not exists request_prayers (
  request_id uuid not null references circle_requests (id) on delete cascade,
  device_id text not null,
  created_at timestamptz not null default now(),
  primary key (request_id, device_id)
);
alter table circle_requests enable row level security;
alter table request_prayers enable row level security;

alter table circle_reports add column if not exists request_id uuid references circle_requests (id) on delete cascade;

create or replace function request_prayer_counts(p_ids uuid[])
returns table (request_id uuid, prayed bigint)
language sql stable as $$
  select rp.request_id, count(*) from request_prayers rp where rp.request_id = any (p_ids) group by rp.request_id
$$;
revoke execute on function request_prayer_counts(uuid[]) from public, anon, authenticated;

-- Who is playing a circle's prayer right now (phones check in every 30 seconds).
create table if not exists circle_presence (
  circle_id uuid not null references circles (id) on delete cascade,
  device_id text not null,
  seen_at timestamptz not null default now(),
  primary key (circle_id, device_id)
);
create index if not exists circle_presence_seen on circle_presence (circle_id, seen_at);
alter table circle_presence enable row level security;

-- The age range someone chose (optional), by phone; only counted in total.
create table if not exists device_profiles (
  device_id text primary key,
  age_range text not null,
  updated_at timestamptz not null default now()
);
alter table device_profiles enable row level security;
