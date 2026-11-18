import { generatePrayer } from '@/lib/api';
import { withTonight } from '@/lib/streak';
import type { GeneratedPrayer, PrayerRequest, Profile } from '@/lib/types';

/** Relations that mean a child, for the kids' bedtime prayer. */
export const CHILD = /\b(?:(?:grand|god|step)?(?:son|daughter|child|kid)s?|baby|boy|girl|niece|nephew)\b|बेटा|बेटी|மகன்|மகள்/i;

const keyOf = (name: string) => name.trim().toLowerCase();

/** The nights this child finished their prayer. */
export function childNights(profile: Profile, name: string) {
  return profile.kidsNights?.[keyOf(name)] ?? [];
}

/** Profile change that records tonight as finished for this child. */
export function withChildFinished(profile: Profile, name: string): Pick<Profile, 'kidsNights'> {
  const all = { ...(profile.kidsNights ?? {}) };
  all[keyOf(name)] = withTonight(all[keyOf(name)]);
  return { kidsNights: all };
}

// The child's prayer starts being written as soon as the "slide to pray" screen opens, so it is
// usually ready by the time the candle is lit and the player appears.
let pending: { key: string; promise: Promise<GeneratedPrayer> } | null = null;

export function startKidsPrayer(profile: Profile, requests: PrayerRequest[], child: { name: string; relation: string }) {
  const key = `${child.name}|${child.relation}`;
  if (pending?.key === key) return;
  const promise = generatePrayer('kids', profile, requests, undefined, child);
  promise.catch(() => {
    if (pending?.promise === promise) pending = null;
  });
  pending = { key, promise };
}

/** The prayer started for this child, if any (used once). */
export function takeKidsPrayer(child: { name: string; relation: string }) {
  const key = `${child.name}|${child.relation}`;
  if (pending?.key !== key) return null;
  const p = pending.promise;
  pending = null;
  return p;
}
