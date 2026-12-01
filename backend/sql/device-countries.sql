-- Country per phone, for app analytics: the two-letter country code of the request
-- (from the CF-IPCountry header), saved with the random device identifier. Never an IP address.
create table if not exists device_countries (
  device_id  text primary key,
  country    text not null check (country ~ '^[A-Z]{2}$'),
  updated_at timestamptz not null default now()
);
alter table device_countries enable row level security;
