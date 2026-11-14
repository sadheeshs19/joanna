// Past prayers, kept on this phone so a prayer someone loved can be heard again.
// "Pray now" is private and is never kept.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { newId } from './store';
import type { PrayerKind } from './types';

export type SavedPrayer = {
  id: string;
  kind: Exclude<PrayerKind, 'now'>;
  title: string;
  script: string;
  audioUrl: string | null;
  /** The night it was for, YYYY-MM-DD. */
  night: string;
  savedAt: string;
};

const KEY = 'joanna.history.v1';
const MAX = 120;

let cache: SavedPrayer[] | null = null;

export async function listSaved(): Promise<SavedPrayer[]> {
  if (cache) return cache;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as SavedPrayer[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

export async function getSaved(id: string) {
  return (await listSaved()).find((p) => p.id === id) ?? null;
}

/** Keep a prayer once it has played; the same prayer on the same night is kept once. */
export async function savePrayer(p: Omit<SavedPrayer, 'id' | 'savedAt'>) {
  const list = await listSaved();
  if (list.some((x) => x.kind === p.kind && x.night === p.night && x.script === p.script)) return;
  cache = [{ ...p, id: newId(), savedAt: new Date().toISOString() }, ...list].slice(0, MAX);
  await AsyncStorage.setItem(KEY, JSON.stringify(cache)).catch(() => {});
}

export async function removeSaved(id: string) {
  cache = (await listSaved()).filter((p) => p.id !== id);
  await AsyncStorage.setItem(KEY, JSON.stringify(cache)).catch(() => {});
}
