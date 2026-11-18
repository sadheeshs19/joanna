import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';

import { savePushToken } from './api';
import { verseFor } from './scripture';
import type { Profile } from './types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

type ReminderInfo = Pick<Profile, 'name' | 'morningReminderHour' | 'family' | 'startedOn'>;

/** "Mia and David", "Mia, David and Mom", "Mia, David and 2 more". */
export function namesLine(names: string[]) {
  const n = names.filter(Boolean);
  if (n.length <= 1) return n[0] ?? '';
  if (n.length <= 3) return `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
  return `${n.slice(0, 2).join(', ')} and ${n.length - 2} more`;
}

const DAYS_AHEAD = 21;
const SIG_KEY = 'joanna.reminders.sig';

/** Ask once, then schedule the morning and evening reminders. */
export async function scheduleDailyReminders(p: ReminderInfo) {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return false;
  registerForPush().catch(() => {});
  await schedule(p);
  return true;
}

/**
 * Keep the reminders current without asking: the mornings are set day by day for three weeks
 * (each with that day's verse), so this rolls them forward and picks up new family names.
 */
export async function refreshReminders(p: ReminderInfo) {
  try {
    const { granted } = await Notifications.getPermissionsAsync();
    if (!granted) return;
    const sig = JSON.stringify([p.name, p.morningReminderHour, p.family.map((f) => f.name), p.startedOn, new Date().toDateString()]);
    if ((await AsyncStorage.getItem(SIG_KEY)) === sig) return;
    await schedule(p);
    await AsyncStorage.setItem(SIG_KEY, sig);
  } catch {
    // reminders are a nicety
  }
}

async function schedule(p: ReminderInfo) {
  const hour = p.morningReminderHour ?? 7;
  const name = p.name?.trim();
  await Notifications.cancelAllScheduledNotificationsAsync();
  // Mornings, one by one: the first two weeks bring a "Who God says you are" card.
  const now = new Date();
  // before Home has noted the first day, today is the first day
  const started = p.startedOn ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hour, 0);
    if (at.getTime() <= now.getTime() + 60_000) continue;
    const v = verseFor(started, at);
    const content = v.hook
      ? { title: 'Who God says you are', body: `${v.hook}. Your card for today is ready${name ? `, ${name}` : ''} ✦`, data: { open: `/share-verse?ref=${encodeURIComponent(v.ref)}` } }
      : { title: 'Joanna', body: `Your blessing for today is ready${name ? `, ${name}` : ''}.`, data: { open: '/' } };
    await Notifications.scheduleNotificationAsync({ content, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at } });
  }
  // Evenings: their own names, so it reads like the prayer it is.
  const fam = namesLine(p.family.map((f) => f.name));
  const evening = fam
    ? `${name ? `${name}, t` : 'T'}onight's prayer for ${fam} is ready.`
    : `${name ? `${name}, t` : 'T'}onight's prayer is ready when you are.`;
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Joanna', body: evening, data: { open: '/player?kind=night' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 21, minute: 0 },
  });
  await AsyncStorage.setItem(
    SIG_KEY,
    JSON.stringify([p.name, p.morningReminderHour, p.family.map((f) => f.name), p.startedOn, new Date().toDateString()]),
  ).catch(() => {});
}

/**
 * Lets the server notify this phone when someone prays for one of its requests.
 * Only runs once notifications are allowed; it never asks on its own.
 */
export async function registerForPush() {
  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;
  const projectId = (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  if (data) await savePushToken(data);
}

/** When someone shares a prayer link: ask (once) to allow notifications, so they hear when people pray. */
export async function askToHearWhenPeoplePray() {
  const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
  if (!granted && canAskAgain) await Notifications.requestPermissionsAsync();
  await registerForPush();
}
