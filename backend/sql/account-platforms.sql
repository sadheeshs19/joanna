-- Which store each account came from, for sign-up counts on the admin page.
-- Only 'ios' (App Store) or 'android' (Google Play) is saved per account, nothing else.
-- It is worked out from the app's first sign-in (the user agent Supabase keeps with the session:
-- "...CFNetwork... Darwin" is the iPhone app, "okhttp" is the Android app), or from Sign in with
-- Apple, which the app only offers on iPhone. Once worked out it is kept, even after sign-out.
create table if not exists public.account_platforms (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  platform   text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now()
);
alter table public.account_platforms enable row level security;

-- Sign-ups per day (India time) and platform ('ios', 'android' or 'unknown'), counts only.
-- Saves the platform of any account not saved yet, then counts.
create or replace function public.admin_signups_by_platform()
returns table (day date, platform text, accounts integer)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  insert into public.account_platforms (user_id, platform)
  select u.id,
    case
      when s.ua ~* '(cfnetwork|darwin|iphone|ipad|ios)' then 'ios'
      when s.ua ~* '(okhttp|android|dalvik)' then 'android'
      when exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'apple') then 'ios'
    end
  from auth.users u
  left join lateral (
    select ss.user_agent as ua from auth.sessions ss
    where ss.user_id = u.id and ss.user_agent is not null
    order by ss.created_at limit 1
  ) s on true
  where not coalesce(u.is_anonymous, false)
    and not exists (select 1 from public.account_platforms p where p.user_id = u.id)
    and (
      s.ua ~* '(cfnetwork|darwin|iphone|ipad|ios|okhttp|android|dalvik)'
      or exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'apple')
    )
  on conflict (user_id) do nothing;

  return query
  select (u.created_at at time zone 'Asia/Kolkata')::date as day,
         coalesce(p.platform, 'unknown') as platform,
         count(*)::integer as accounts
  from auth.users u
  left join public.account_platforms p on p.user_id = u.id
  where not coalesce(u.is_anonymous, false)
  group by 1, 2;
end;
$$;

revoke all on function public.admin_signups_by_platform() from public, anon, authenticated;
grant execute on function public.admin_signups_by_platform() to service_role;
