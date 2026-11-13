// Testing aid: preview the app as if it were another night (hidden in Settings).
import AsyncStorage from '@react-native-async-storage/async-storage';

import { setPreviewDay } from './api';

const KEY = 'joanna.previewDay.v1';

async function loadPreviewDay() {
  const day = await AsyncStorage.getItem(KEY).catch(() => null);
  setPreviewDay(day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null);
}

/** Loaded as soon as the app starts. */
export const previewReady = loadPreviewDay();

export async function savePreviewDay(day: string | null) {
  setPreviewDay(day);
  if (day) await AsyncStorage.setItem(KEY, day).catch(() => {});
  else await AsyncStorage.removeItem(KEY).catch(() => {});
}

const y = new Date().getMonth() === 0 ? new Date().getFullYear() - 1 : new Date().getFullYear();
export const PREVIEW_DAYS = [
  { label: '26 Nov · Christmas look starts', day: `${y}-11-26` },
  { label: '1 Dec · Night 1', day: `${y}-12-01` },
  { label: '12 Dec · Night 12', day: `${y}-12-12` },
  { label: '24 Dec · Christmas Eve', day: `${y}-12-24` },
  { label: '25 Dec · Christmas', day: `${y}-12-25` },
  { label: '7 Jan · Season over', day: `${y + 1}-01-07` },
];
