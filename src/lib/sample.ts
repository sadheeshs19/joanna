import AsyncStorage from '@react-native-async-storage/async-storage';

// The 1-minute sample at the end of setup plays once per phone. After it's tapped, setup shows only
// Continue, even after the app is closed and opened again or setup is gone through again, so the
// server isn't asked to write it again.
const KEY = 'joanna.sampleUsed';
let used: boolean | null = null;

export async function sampleUsed(): Promise<boolean> {
  if (used !== null) return used;
  used = (await AsyncStorage.getItem(KEY).catch(() => null)) === '1';
  return used;
}

export function markSampleUsed() {
  used = true;
  AsyncStorage.setItem(KEY, '1').catch(() => {});
}
