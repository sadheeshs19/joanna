import { nightKey, nightNow } from './api';

/** Add tonight to the list of nights prayed (kept to the last 400). */
export function withTonight(nights: string[] | undefined, now = nightNow()) {
  const key = nightKey(now);
  const list = nights ?? [];
  if (list.includes(key)) return list;
  return [...list, key].sort().slice(-400);
}

function back(d: Date, n = 1) {
  const x = new Date(d.getTime());
  x.setDate(x.getDate() - n);
  return x;
}

/**
 * Nights in a row, counting back from tonight (or last night if tonight hasn't been prayed yet).
 * Grace: one missed night in any 7 is forgiven, so a busy evening doesn't put the candle out.
 * Two missed nights in a row end the streak.
 */
function walk(set: Set<string>, from: Date) {
  let count = 0;
  let day = new Date(from.getTime());
  let lastGrace = -99; // position (in nights walked) of the last grace night
  let pos = 0;
  const graced: string[] = [];
  for (;;) {
    const key = nightKey(day);
    if (set.has(key)) {
      count += 1;
    } else if ((count > 0 || pos === 0) && pos - lastGrace > 6 && set.has(nightKey(back(day)))) {
      lastGrace = pos;
      graced.push(key);
    } else break;
    day = back(day);
    pos += 1;
  }
  return { count, graced };
}

export function streak(nights: string[] | undefined, now = nightNow()) {
  return streakInfo(nights, now).count;
}

export type NightState = 'lit' | 'grace' | 'tonight' | 'missed';

export function streakInfo(nights: string[] | undefined, now = nightNow()) {
  const tonight = nightKey(now);
  // nights from a date preview that are still ahead don't count yet
  const list = (nights ?? []).filter((k) => k <= tonight);
  const set = new Set(list);
  const prayedTonight = set.has(tonight);
  const start = prayedTonight ? now : back(now);
  const { count, graced } = walk(set, start);

  // The last seven nights, oldest first, ending tonight.
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = back(now, 6 - i);
    const key = nightKey(d);
    const state: NightState = set.has(key) ? 'lit' : graced.includes(key) ? 'grace' : key === tonight ? 'tonight' : 'missed';
    // the weekday of the evening (nightKey is the evening's date)
    const [y, m, dd] = key.split('-').map(Number);
    const label = new Date(y, m - 1, dd).toLocaleDateString(undefined, { weekday: 'narrow' });
    return { key, state, label };
  });

  // Best ever: the longest walk ending on any night prayed.
  let best = count;
  for (const key of list) {
    const [y, m, dd] = key.split('-').map(Number);
    const d = new Date(y, m - 1, dd, 21);
    best = Math.max(best, walk(set, d).count);
  }

  return {
    count,
    best,
    total: list.length,
    week,
    prayedTonight,
    graceUsed: graced.length > 0,
    /** Prayed before, but the streak has gone out: welcome them back, never scold. */
    welcomeBack: count === 0 && list.length > 0,
  };
}

export const MILESTONES = [3, 7, 14, 21, 30, 40, 100] as const;

export const MILESTONE_VERSES: Record<number, { text: string; ref: string }> = {
  3: { text: 'They are new every morning: great is thy faithfulness.', ref: 'Lamentations 3:23' },
  7: { text: 'I will both lay me down in peace, and sleep: for thou, LORD, only makest me dwell in safety.', ref: 'Psalm 4:8' },
  14: { text: 'Behold, he that keepeth Israel shall neither slumber nor sleep.', ref: 'Psalm 121:4' },
  21: { text: 'They that wait upon the LORD shall renew their strength.', ref: 'Isaiah 40:31' },
  30: { text: 'And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus.', ref: 'Philippians 4:7' },
  40: { text: 'When I remember thee upon my bed, and meditate on thee in the night watches.', ref: 'Psalm 63:6' },
  100: { text: 'To shew forth thy lovingkindness in the morning, and thy faithfulness every night.', ref: 'Psalm 92:2' },
};
