import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';

import { savePushToken } from './api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** Ask once, then schedule the daily morning blessing and evening prayer reminders. */
export async function scheduleDailyReminders(name: string, morningHour: number) {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return false;
  registerForPush().catch(() => {});
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Joanna', body: `Your blessing for today is ready${name ? `, ${name}` : ''}.`, data: { open: '/' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: morningHour, minute: 0 },
  });
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Joanna', body: "Tonight's prayer is ready when you are.", data: { open: '/player?kind=night' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 21, minute: 0 },
  });
  return true;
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
