// Meta (Facebook) SDK: lets Meta count installs and app opens from its ads.
// The SDK starts itself at launch (isAutoInitEnabled in app.json) and logs installs and
// app opens on its own (autoLogAppEventsEnabled). This file only tells it whether the person
// allowed tracking on iPhone, and asks them once, after setup.
import { getTrackingPermissionsAsync, requestTrackingPermissionsAsync } from 'expo-tracking-transparency';
import { Platform } from 'react-native';
import { AppEventsLogger, Settings } from 'react-native-fbsdk-next';

async function applyTrackingAnswer(granted: boolean) {
  try {
    await Settings.setAdvertiserTrackingEnabled(granted);
  } catch {}
}

/** Call once at launch. Makes sure the SDK is running and knows the current tracking answer. */
export function startMeta() {
  try {
    Settings.initializeSDK();
  } catch {
    return;
  }
  if (Platform.OS !== 'ios') return;
  getTrackingPermissionsAsync()
    .then((p) => applyTrackingAnswer(p.granted))
    .catch(() => {});
}

let asked = false;

/** iPhone only: shows Apple's "Allow tracking?" prompt the first time, then passes the answer to Meta. */
export async function askTrackingOnce() {
  if (Platform.OS !== 'ios' || asked) return;
  asked = true;
  try {
    const current = await getTrackingPermissionsAsync();
    const answer = current.status === 'undetermined' ? await requestTrackingPermissionsAsync() : current;
    await applyTrackingAnswer(answer.granted);
    AppEventsLogger.flush();
  } catch {}
}
