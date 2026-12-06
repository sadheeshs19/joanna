import AsyncStorage from '@react-native-async-storage/async-storage';

import { track } from './analytics';
import { newId, whoName } from './store';
import type { GeneratedPrayer, PrayerKind, PrayerRequest, Profile } from './types';

// Set EXPO_PUBLIC_API_URL in .env (for example https://joanna-api.onrender.com).
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');
// The Joanna website: home page, privacy policy, support and prayer invite links.
// Free Render address for now; switch to your own domain later by changing the env value.
export const INVITE_BASE = (process.env.EXPO_PUBLIC_INVITE_BASE ?? API_URL).replace(/\/$/, '');
export const SITE_URL = INVITE_BASE;

const DEVICE_KEY = 'joanna.device.v1';
let deviceId: string | null = null;

/** A random id that identifies this install to the backend (no account needed). */
export async function getDeviceId() {
  if (deviceId) return deviceId;
  const saved = await AsyncStorage.getItem(DEVICE_KEY);
  deviceId = saved ?? `dev_${newId()}${newId()}`;
  if (!saved) await AsyncStorage.setItem(DEVICE_KEY, deviceId);
  return deviceId;
}

// This install's RevenueCat id (set from lib/purchases), so the server can check the subscription itself.
let rcUser: string | null = null;
let rcUserSet: () => void = () => {};
const rcUserReady = new Promise<void>((resolve) => {
  rcUserSet = resolve;
  setTimeout(resolve, 1500); // never hold a request up for long
});
export function setPurchaseUser(id: string | null) {
  rcUser = id;
  rcUserSet();
}

async function call<T>(path: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
  await rcUserReady;
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-device-id': await getDeviceId(),
      ...(rcUser ? { 'x-rc-user': rcUser } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return (await res.json()) as T;
}

/** Save (or clear, with null) the optional age range. Best effort. */
export async function saveAgeRange(ageRange: string | null) {
  await call('/api/about-me', { ageRange }).catch(() => {});
}

// Prayer circles to remember in tonight's prayer (set from lib/circles, kept here to avoid a loop of imports).
let circlesTonight: { id: string; title: string; verse?: string }[] = [];
export function setTonightCircles(list: { id: string; title: string; verse?: string }[]) {
  circlesTonight = list.slice(0, 5);
}
export const tonightCircleIds = () => circlesTonight.map((c) => c.id);

// Joanna Family: the others in the family and the family's requests, named in tonight's prayer
// (set from lib/family, kept here to avoid a loop of imports).
type FamilyTonight = {
  members: { name: string; relation: string }[];
  requests: { title: string; details?: string; forWhom: string[]; date?: string }[];
};
let familyTonight: FamilyTonight | null = null;
export function setTonightFamily(f: FamilyTonight | null) {
  familyTonight = f;
}

/** What the prayer writer needs to know, with ids turned into names. */
function prayerContext(profile: Profile, requests: PrayerRequest[]) {
  return {
    name: profile.name,
    tradition: profile.tradition,
    language: profile.language ?? 'en',
    intentions: profile.intentions,
    family: [
      ...profile.family.map((f) => ({ name: f.name, relation: f.relation })),
      // family members on their own phones, unless already added by hand
      ...(familyTonight?.members ?? []).filter((m) => !profile.family.some((f) => f.name.trim().toLowerCase() === m.name.trim().toLowerCase())),
    ],
    openRequests: [
      ...requests
        .filter((r) => r.status === 'open' && r.includeTonight)
        .slice(0, 5)
        .map((r) => ({
          title: r.title,
          details: r.details,
          forWhom: r.forWhom.map((id) => whoName(profile, id)).filter(Boolean),
          date: r.date,
        })),
      ...(familyTonight?.requests ?? []),
    ],
    ...(circlesTonight.length ? { circles: circlesTonight.map((c) => ({ title: c.title, verse: c.verse })) } : {}),
  };
}

/**
 * The "night" a moment belongs to, as YYYY-MM-DD in local time.
 * Before 4 am still counts as the night before, so a 1 am prayer is last night's.
 */
// A date to preview (for testing seasonal looks like Christmas), set from Settings. Only the
// app's idea of "tonight" changes; the phone's clock and the prayer streak are untouched.
let previewDay: string | null = null;
export const getPreviewDay = () => previewDay;
export function setPreviewDay(day: string | null) {
  // Development builds only: in App Store / Play builds the app always uses the real date,
  // so the preview can't be used to unlock the free December prayers on other nights.
  previewDay = __DEV__ ? day : null;
}

/** The moment to count prayers from: now, or the preview night (at 9 pm) while previewing another date. */
export function nightNow(): Date {
  if (!previewDay) return new Date();
  const [y, m, d] = previewDay.split('-').map(Number);
  return new Date(y, m - 1, d, 21);
}

export function nightKey(d?: Date) {
  if (!d && previewDay) return previewDay;
  const t = new Date((d ?? new Date()).getTime() - 4 * 3600_000);
  const m = `${t.getMonth() + 1}`.padStart(2, '0');
  const day = `${t.getDate()}`.padStart(2, '0');
  return `${t.getFullYear()}-${m}-${day}`;
}

// Tonight's prayer and this morning's blessing are made once and reused: a prayer that is
// already being prepared (or was prepared earlier today) is not requested twice.
const prepared = new Map<string, Promise<GeneratedPrayer>>();

// Whether this install has Joanna Premium (set from lib/purchases). Only subscribers get the
// premium voice and a personal prayer on the free Advent nights; everyone else gets the free
// voice, and free Advent nights are one shared prayer recorded once for everyone.
let premium = false;
export function setPremiumForPrayers(on: boolean) {
  premium = on;
}

/** 1 to 24 December, by the same night the prayers use. */
function adventNight(day: string) {
  const [, m, d] = day.split('-').map(Number);
  return m === 12 && d >= 1 && d <= 24;
}

/** Count a prayer request and whether it came back (only the kind and the status code, never its words). */
function measured<T>(job: Promise<T>, props: { kind: PrayerKind; premium: boolean; shared?: boolean; sample?: boolean }) {
  track('prayer_requested', props);
  job.then(
    () => track('prayer_ready', props),
    (e: unknown) => {
      const status = Number(/\((\d{3})\)/.exec(String((e as Error)?.message ?? ''))?.[1]) || null;
      track('prayer_failed', { ...props, status });
    },
  );
  return job;
}

export function generatePrayer(
  kind: PrayerKind,
  profile: Profile,
  requests: PrayerRequest[],
  situation?: string,
  child?: { name: string; relation: string },
  opts: { first?: boolean } = {},
) {
  const context = { ...prayerContext(profile, requests), ...(kind === 'kids' && child ? { child } : {}) };
  const day = nightKey();
  const voice = premium && profile.voice && profile.voice !== 'joanna' ? profile.voice : undefined;
  // The first prayer is always personal; after that, free listeners share tonight's Advent prayer.
  const shared = kind === 'night' && !premium && !opts.first && adventNight(day) ? true : undefined;
  if (kind === 'now') return measured(call<GeneratedPrayer>('/api/prayers', { kind, situation, context, voice, premium }), { kind, premium });
  // The first prayer at the end of setup is a short sample (about a minute), not tonight's full prayer.
  const sample = kind === 'night' && opts.first ? true : undefined;
  const key = JSON.stringify([kind, day, context, voice, premium, shared, sample]);
  const existing = prepared.get(key);
  if (existing) return existing;
  const job = measured(call<GeneratedPrayer>('/api/prayers', { kind, day, context, voice, premium, shared, sample }), {
    kind,
    premium,
    shared: !!shared,
    sample: !!sample,
  });
  prepared.set(key, job);
  job.catch(() => prepared.delete(key)); // let a failed one be tried again
  return job;
}

/** Start preparing a prayer in the background so it plays at once when opened. */
export function prepareAhead(kind: 'night' | 'morning', profile: Profile, requests: PrayerRequest[], opts: { first?: boolean } = {}) {
  if (!profile.name) return;
  generatePrayer(kind, profile, requests, undefined, undefined, opts).catch(() => {});
}

export async function createInvite(request: PrayerRequest, profile: Profile, unspoken = false) {
  const res = await call<{ token: string }>('/api/invites', {
    title: unspoken ? null : request.title,
    details: unspoken ? null : request.details,
    fromName: profile.name,
    visibility: request.visibility,
  });
  return { token: res.token, url: `${INVITE_BASE}/p/${res.token}` };
}

export function fetchPrayed(tokens: string[]) {
  return call<Record<string, { count: number; names: string[] }>>('/api/invites/status', { tokens });
}

export function markInviteAnswered(token: string, note?: string) {
  return call<{ ok: true }>(`/api/invites/${token}/answered`, { note });
}

export function closeInvite(token: string) {
  return call<{ ok: true }>(`/api/invites/${token}/close`, {});
}

/** Remember where to send "someone prayed for you" notifications for this install. */
export function savePushToken(token: string) {
  return call<{ ok: boolean }>('/api/push-token', { token });
}
