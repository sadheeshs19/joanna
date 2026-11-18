// The three-night recap: after three nights in a row, each bedtime prayer heard to the end,
// a look back at what those nights held.
import { nightKey, nightNow } from './api';
import { verseFor } from './scripture';
import type { PrayerRequest, Profile } from './types';

const DAY = 86_400_000;

/** Note tonight's prayer as heard, with its length in seconds (kept to the last 40 nights). */
export function withHeard(map: Record<string, number> | undefined, seconds: number, now = nightNow()) {
  const key = nightKey(now);
  const next = { ...(map ?? {}) };
  next[key] = (next[key] ?? 0) + Math.max(0, seconds);
  const keys = Object.keys(next).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - 40))) delete next[k];
  return next;
}

/** The last three nights, oldest first, ending tonight. */
export function lastThreeNights(now = nightNow()) {
  return [2, 1, 0].map((i) => nightKey(new Date(now.getTime() - i * DAY)));
}

/** Prayed all three of the last three nights, each heard to the end. */
export function recapReady(profile: Profile) {
  const heard = profile.heardNights ?? {};
  return lastThreeNights().every((k) => k in heard);
}

export type RecapStats = {
  nights: { key: string; label: string }[];
  minutes: number;
  family: string[];
  namedTimes: number;
  requests: number;
  requestExample?: string;
  verses: string[];
};

export function recapStats(profile: Profile, requests: PrayerRequest[]): RecapStats {
  const keys = lastThreeNights();
  const heard = profile.heardNights ?? {};
  // a prayer whose length wasn't known counts as an ordinary bedtime prayer, about eight minutes
  const seconds = keys.reduce((n, k) => n + (heard[k] || 480), 0);
  const family = profile.family.map((f) => f.name).filter(Boolean);
  const open = requests.filter((r) => r.status === 'open' && r.includeTonight);
  return {
    nights: keys.map((key) => {
      const [y, m, d] = key.split('-').map(Number);
      return { key, label: new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase() };
    }),
    minutes: Math.max(3, Math.round(seconds / 60)),
    family,
    namedTimes: family.length * 3,
    requests: open.length,
    requestExample: open[0]?.title,
    verses: keys.map((key) => {
      const [y, m, d] = key.split('-').map(Number);
      return verseFor(profile.startedOn, new Date(y, m - 1, d, 12)).ref;
    }),
  };
}
