import { generatePrayer } from '@/lib/api';
import type { GeneratedPrayer, PrayerRequest, Profile } from '@/lib/types';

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
