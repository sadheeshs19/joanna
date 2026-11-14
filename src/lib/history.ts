// Past prayers, kept on this phone so a prayer someone loved can be heard again.
// "Pray now" is private and is never kept. The audio is saved on the phone too, so hearing a
// prayer again needs no download and nothing new is made.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';

import { newId } from './store';
import type { PrayerKind } from './types';

export type SavedPrayer = {
  id: string;
  kind: Exclude<PrayerKind, 'now'>;
  title: string;
  script: string;
  audioUrl: string | null;
  /** The recording saved on this phone, once downloaded. */
  localUri?: string;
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

const persist = () => AsyncStorage.setItem(KEY, JSON.stringify(cache ?? [])).catch(() => {});

function audioDir() {
  const dir = new Directory(Paths.document, 'prayers');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

function deleteAudio(p: SavedPrayer) {
  try {
    if (p.localUri) {
      const f = new File(p.localUri);
      if (f.exists) f.delete();
    }
  } catch {
    // already gone
  }
}

/** The saved recording on this phone, if it is still there. */
export function localAudio(p: Pick<SavedPrayer, 'localUri'> | null | undefined) {
  if (!p?.localUri) return null;
  try {
    return new File(p.localUri).exists ? p.localUri : null;
  } catch {
    return null;
  }
}

/** Keep a prayer once it has played (the same prayer on the same night is kept once), and save its audio. */
export async function savePrayer(p: Omit<SavedPrayer, 'id' | 'savedAt' | 'localUri'>) {
  const list = await listSaved();
  if (list.some((x) => x.kind === p.kind && x.night === p.night && x.script === p.script)) return;
  const entry: SavedPrayer = { ...p, id: newId(), savedAt: new Date().toISOString() };
  const all = [entry, ...list];
  all.slice(MAX).forEach(deleteAudio);
  cache = all.slice(0, MAX);
  await persist();
  if (!p.audioUrl) return;
  try {
    const file = await File.downloadFileAsync(p.audioUrl, new File(audioDir(), `${entry.id}.mp3`));
    entry.localUri = file.uri;
    await persist();
  } catch {
    // keep the online copy; it plays from there
  }
}

/** Tonight's prayer of this kind, already on the phone ("Listen again" plays it with no download). */
export async function tonightsSaved(kind: SavedPrayer['kind'], night: string) {
  const hit = (await listSaved()).find((p) => p.kind === kind && p.night === night);
  return hit && localAudio(hit) ? hit : null;
}

export async function removeSaved(id: string) {
  const list = await listSaved();
  list.filter((p) => p.id === id).forEach(deleteAudio);
  cache = list.filter((p) => p.id !== id);
  await persist();
}
