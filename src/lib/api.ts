import AsyncStorage from '@react-native-async-storage/async-storage';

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

async function call<T>(path: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-device-id': await getDeviceId() },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return (await res.json()) as T;
}

/** What the prayer writer needs to know, with ids turned into names. */
function prayerContext(profile: Profile, requests: PrayerRequest[]) {
  return {
    name: profile.name,
    tradition: profile.tradition,
    intentions: profile.intentions,
    family: profile.family.map((f) => ({ name: f.name, relation: f.relation })),
    openRequests: requests
      .filter((r) => r.status === 'open' && r.includeTonight)
      .slice(0, 5)
      .map((r) => ({
        title: r.title,
        details: r.details,
        forWhom: r.forWhom.map((id) => whoName(profile, id)).filter(Boolean),
        date: r.date,
      })),
  };
}

export function generatePrayer(kind: PrayerKind, profile: Profile, requests: PrayerRequest[], situation?: string) {
  return call<GeneratedPrayer>('/api/prayers', { kind, situation, context: prayerContext(profile, requests) });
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
