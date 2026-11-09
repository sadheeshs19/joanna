import * as Notifications from 'expo-notifications';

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
