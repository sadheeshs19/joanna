// Prayer circles: ready-made circles everyone can pray with, and private circles shared by link.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { API_URL, getDeviceId, nightKey, setTonightCircles } from './api';
import { supabase } from './supabase';

export type CircleVerse = { ref: string; text: string };

export type CircleSummary = {
  id: string;
  kind: 'official' | 'private';
  slug: string | null;
  title: string;
  description: string;
  icon: string;
  ownerName: string | null;
  verse: CircleVerse | null;
  tonight: number;
  week: number;
  members: number;
  featured?: boolean;
  isOwner?: boolean;
  /** People playing this circle's prayer right now (0 unless at least 2). */
  now?: number;
  /** This phone prayed with the circle tonight. */
  prayedTonight?: boolean;
};

export type CircleComment = {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
  amens: number;
  amenByMe: boolean;
  mine: boolean;
};

export type CircleDetail = CircleSummary & {
  isOwner: boolean;
  isMember: boolean;
  prayedTonight: boolean;
  inviteCode: string | null;
  update: { text: string; at: string } | null;
  comments: CircleComment[];
};

export type Safety = { message: string; resources: { label: string; phone?: string; url?: string }[] };

/** An error from the server, with the words to show and, for a message that sounded like a crisis, help to offer. */
export class CircleError extends Error {
  constructor(message: string, public status: number, public safety?: Safety) {
    super(message);
  }
}

async function call<T>(path: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
  const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
  const token = data.session?.access_token;
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      'x-device-id': await getDeviceId(),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string; safety?: Safety };
  if (!res.ok) throw new CircleError(json.error ?? `Something went wrong (${res.status})`, res.status, json.safety);
  return json;
}

const day = () => nightKey();

// ---- Circles ------------------------------------------------------------------------
export const listCircles = () => call<{ official: CircleSummary[]; mine: CircleSummary[] }>(`/api/circles?day=${day()}`);
export const getCircle = (id: string) => call<CircleDetail>(`/api/circles/${id}?day=${day()}`);
export const previewInvite = (code: string) => call<CircleSummary>(`/api/circles/invite/${encodeURIComponent(code)}`);
export const joinCircle = (code: string, name: string) => call<{ id: string }>('/api/circles/join', { code, name });
export const createCircle = (title: string, description: string, name: string) =>
  call<{ id: string; inviteCode: string }>('/api/circles', { title, description, name });
export const updateCircle = (id: string, patch: { verseRef?: string; update?: string | null; title?: string; description?: string }) =>
  call<{ ok: true }>(`/api/circles/${id}`, patch, 'PATCH');
export const deleteCircle = (id: string) => call<{ ok: true }>(`/api/circles/${id}`, undefined, 'DELETE');
export const leaveCircle = (id: string) => call<{ ok: true }>(`/api/circles/${id}/leave`, {});
/** Tonight's spoken prayer for a circle (made the first time anyone plays it). */
export const circlePrayer = (id: string) => call<{ audioUrl: string; script: string }>(`/api/circles/${id}/prayer?day=${day()}`);
/** Tell the server this phone is (or stopped) playing the circle's prayer. */
export const sendPresence = (id: string, playing: boolean) => call<{ now: number }>(`/api/circles/${id}/presence`, { playing });
export const markPrayed = (ids: string[]) => call<{ ok: true }>('/api/circles/prayed', { ids, day: day() });

// ---- Prayer requests ------------------------------------------------------------------
export type PrayerRequest = {
  id: string;
  authorId: string;
  authorName: string;
  anonymous: boolean;
  body: string;
  answered: boolean;
  answerNote: string | null;
  createdAt: string;
  prayed: number;
  prayedByMe: boolean;
  mine: boolean;
};
export const listRequests = (circleId: string) => call<PrayerRequest[]>(`/api/circles/${circleId}/requests`);
export const askForPrayer = (circleId: string, body: string, name: string, anonymous: boolean) =>
  call<{ id: string }>(`/api/circles/${circleId}/requests`, { body, name, anonymous });
export const prayForRequest = (id: string) => call<{ prayed: number; prayedByMe: boolean }>(`/api/requests/${id}/pray`, {});
export const markAnswered = (id: string, note: string) => call<{ ok: true }>(`/api/requests/${id}/answered`, { note });
export const deleteRequest = (id: string) => call<{ ok: true }>(`/api/requests/${id}`, undefined, 'DELETE');

// ---- Comments and safety -------------------------------------------------------------
export const postComment = (id: string, body: string, name: string) => call<{ id: string; createdAt: string }>(`/api/circles/${id}/comments`, { body, name });
export const deleteComment = (id: string) => call<{ ok: true }>(`/api/comments/${id}`, undefined, 'DELETE');
export const toggleAmen = (id: string) => call<{ amen: boolean }>(`/api/comments/${id}/amen`, {});
export const report = (what: { circleId?: string; commentId?: string; requestId?: string }, reason: string) => call<{ ok: true }>('/api/report', { ...what, reason });
export const blockUser = (userId: string) => call<{ ok: true }>('/api/block', { userId, block: true });

// ---- Bible (for the verse picker) ----------------------------------------------------
export type BookInfo = { name: string; display: string; chapters: number };
export type FoundVerse = { ref: string; text: string };
export const bibleBooks = () => call<BookInfo[]>('/api/bible/books');
export const bibleChapter = (book: string, c: number) => call<FoundVerse[]>(`/api/bible/chapter?book=${encodeURIComponent(book)}&c=${c}`);
export const bibleSearch = (q: string) => call<FoundVerse[]>(`/api/bible/search?q=${encodeURIComponent(q)}`);
export const bibleSuggest = (about: string) => call<FoundVerse[]>(`/api/bible/suggest?about=${encodeURIComponent(about)}`);

// ---- Circles in tonight's prayer -----------------------------------------------------
// The circles someone joined are remembered on the phone, so tonight's prayer can include them
// without waiting for the server.
const JOINED_KEY = 'joanna.circles.joined.v1';
export type JoinedCircle = { id: string; title: string; verse?: string };

export async function rememberJoined(list: CircleSummary[]) {
  const joined: JoinedCircle[] = list.slice(0, 5).map((c) => ({ id: c.id, title: c.title, verse: c.verse?.ref }));
  await AsyncStorage.setItem(JOINED_KEY, JSON.stringify(joined)).catch(() => {});
  await loadTonightCircles();
}

export async function joinedCircles(): Promise<JoinedCircle[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(JOINED_KEY)) ?? '[]') as JoinedCircle[];
  } catch {
    return [];
  }
}

// Ready-made circles someone chose to pray with (no account needed).
const PRAYING_KEY = 'joanna.circles.praying.v1';
export async function prayingWith(): Promise<JoinedCircle[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(PRAYING_KEY)) ?? '[]') as JoinedCircle[];
  } catch {
    return [];
  }
}
export async function setPrayingWith(c: CircleSummary, on: boolean) {
  const now = (await prayingWith()).filter((x) => x.id !== c.id);
  if (on) now.unshift({ id: c.id, title: c.title, verse: c.verse?.ref });
  await AsyncStorage.setItem(PRAYING_KEY, JSON.stringify(now.slice(0, 5))).catch(() => {});
  await loadTonightCircles();
}

/** All circles to remember in tonight's prayer: private ones joined, then ready-made ones chosen. */
export async function tonightsCircles() {
  const [a, b] = await Promise.all([joinedCircles(), prayingWith()]);
  const seen = new Set<string>();
  return [...a, ...b].filter((c) => !seen.has(c.id) && seen.add(c.id)).slice(0, 5);
}

/** Load the remembered circles into tonight's prayer (called at start and after changes). */
export async function loadTonightCircles() {
  setTonightCircles(await tonightsCircles());
}

// ---- Community guidelines ------------------------------------------------------------
const AGREED_KEY = 'joanna.circles.guidelines.v1';
export const agreedToGuidelines = async () => (await AsyncStorage.getItem(AGREED_KEY).catch(() => null)) === '1';
export const agreeToGuidelines = () => AsyncStorage.setItem(AGREED_KEY, '1').catch(() => {});
