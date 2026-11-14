// What is free and what needs Joanna Premium, in one place.
//
// Free for everyone:
//   • the first bedtime prayer (any night, replayable that night)
//   • every bedtime prayer from 1 to 25 December ("24 Nights to Christmas")
//   • one short "Pray now" prayer a day
//   • joining circles, praying along, verse cards, the journal, reminders and the streak
// Premium:
//   • a personal bedtime prayer every other night, morning blessings, unlimited "Pray now"
import { nightKey } from './api';
import { adventTonight } from './advent';
import { isChristmasDay } from './christmas';
import type { Profile } from './types';

/** Today, as YYYY-MM-DD in local time (a day, not a "night", so it rolls over at midnight). */
export function dayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 1 to 25 December: the Advent series and Christmas night are free for everyone. */
export function freeSeasonTonight(day = nightKey()) {
  return adventTonight(day) !== null || isChristmasDay(day);
}

/** The one free first prayer: unused, or used tonight (so it can be replayed). */
export function firstPrayerFree(profile: Profile) {
  return !profile.freeNightUsed || profile.freeNightUsed === nightKey();
}

/** Whether tonight's bedtime prayer can play without a subscription, and why. */
export function nightAccess(profile: Profile, isPremium: boolean): 'premium' | 'season' | 'first' | 'locked' {
  if (isPremium) return 'premium';
  if (freeSeasonTonight()) return 'season';
  if (firstPrayerFree(profile)) return 'first';
  return 'locked';
}

/** One "Pray now" a day is free. */
export function freeNowAvailable(profile: Profile) {
  return profile.freeNowUsed !== dayKey();
}

export function nowAccess(profile: Profile, isPremium: boolean): 'premium' | 'free' | 'locked' {
  if (isPremium) return 'premium';
  return freeNowAvailable(profile) ? 'free' : 'locked';
}
