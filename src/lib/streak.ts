import { nightKey } from './api';

/** Add tonight to the list of nights prayed (kept to the last 400). */
export function withTonight(nights: string[] | undefined, now = new Date()) {
  const key = nightKey(now);
  const list = nights ?? [];
  if (list.includes(key)) return list;
  return [...list, key].sort().slice(-400);
}

/** Nights in a row, counting back from tonight (or last night if tonight hasn't been prayed yet). */
export function streak(nights: string[] | undefined, now = new Date()) {
  const set = new Set(nights ?? []);
  if (!set.size) return 0;
  const day = new Date(now.getTime());
  if (!set.has(nightKey(day))) day.setDate(day.getDate() - 1);
  let count = 0;
  while (set.has(nightKey(day))) {
    count += 1;
    day.setDate(day.getDate() - 1);
  }
  return count;
}
