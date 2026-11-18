// Joanna Family: people on their own phones praying for each other each night.
// Kept in one small shared store, so the Family tab, Home and Circles all show the same family,
// and tonight's prayer can name everyone in it.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback, useSyncExternalStore } from 'react';

import { API_URL, getDeviceId, nightKey, setTonightFamily, SITE_URL } from './api';
import { CircleError, type Safety } from './circles';
import { supabase } from './supabase';

export type FamilyMemberView = {
  id: string;
  name: string;
  /** What you call them ("Mother"), if set. */
  relation: string | null;
  isMe: boolean;
  prayedTonight: boolean;
  prayedAt: string | null;
};

export type FamilyRequest = {
  id: string;
  title: string;
  details: string | null;
  until: string | null;
  status: 'open' | 'answered';
  authorName: string;
  mine: boolean;
  answeredNote: string | null;
  answeredAt: string | null;
  createdAt: string;
  nights: number;
  prayedBy: string[];
};

export type Family = {
  id: string;
  name: string;
  inviteCode: string;
  isOwner: boolean;
  streak: number;
  members: FamilyMemberView[];
  requests: FamilyRequest[];
};

export const FAMILY_RELATIONS = ['Mother', 'Father', 'Son', 'Daughter', 'Brother', 'Sister', 'Spouse', 'Grandparent', 'Grandchild', 'Cousin', 'Friend'];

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

// ---- The shared store ------------------------------------------------------------------------
const KEY = 'joanna.family.v1';
let current: Family | null = null;
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function set(f: Family | null) {
  current = f;
  loaded = true;
  setTonightFamily(familyForPrayer());
  emit();
  AsyncStorage.setItem(KEY, JSON.stringify(f)).catch(() => {});
}

AsyncStorage.getItem(KEY)
  .then((raw) => {
    if (!loaded && raw) {
      current = JSON.parse(raw);
      setTonightFamily(familyForPrayer());
      emit();
    }
  })
  .catch(() => {});

/** The family as last seen (from the phone's copy until the server answers). */
export const familyNow = () => current;

let inflight: Promise<Family | null> | null = null;
let lastFetch = 0;
export function refreshFamily(opts: { ifStale?: boolean } = {}): Promise<Family | null> {
  if (inflight) return inflight;
  // screens ask whenever they come into view; once every 20 seconds is plenty
  if (opts.ifStale && current && Date.now() - lastFetch < 20_000) return Promise.resolve(current);
  lastFetch = Date.now();
  inflight = (async () => {
    const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
    if (!data.session) {
      set(null);
      return null;
    }
    const r = await call<{ family: Family | null }>(`/api/family?day=${nightKey()}`);
    set(r.family);
    return r.family;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** The family, kept fresh: loads on first use and whenever `refresh` is called. */
export function useFamily() {
  const family = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  const refresh = useCallback(() => refreshFamily().catch(() => current), []);
  useFocusEffect(
    useCallback(() => {
      refreshFamily({ ifStale: true }).catch(() => {});
    }, []),
  );
  return { family, refresh };
}

// ---- Actions -----------------------------------------------------------------------------------
export async function createFamily(name: string, myName: string) {
  const r = await call<{ family: Family }>('/api/family', { name, myName, day: nightKey() });
  set(r.family);
  return r.family;
}
export const previewFamily = (code: string) =>
  call<{ name: string; ownerName: string | null; members: string[] }>(`/api/family/invite/${encodeURIComponent(code)}`);
export async function joinFamily(code: string, myName: string, relation: string) {
  const r = await call<{ family: Family }>('/api/family/join', { code, myName, relation, day: nightKey() });
  set(r.family);
  return r.family;
}
export async function setRelation(memberId: string, relation: string) {
  await call('/api/family/relation', { memberId, relation });
  await refreshFamily();
}
export async function renameFamily(name: string) {
  await call('/api/family/rename', { name });
  await refreshFamily();
}
export async function leaveFamily() {
  await call('/api/family/leave', {});
  set(null);
}
export async function addFamilyRequest(title: string, details: string, until: string | null) {
  await call('/api/family/requests', { title, details, until });
  await refreshFamily();
}
export async function answerFamilyRequest(id: string, note?: string) {
  await call(`/api/family/requests/${id}/answered`, { note });
  await refreshFamily();
}
export async function removeFamilyRequest(id: string) {
  await call(`/api/family/requests/${id}`, undefined, 'DELETE');
  await refreshFamily();
}

/** After tonight's prayer: the rest of the family hears "… prayed for you tonight". Quietly does nothing outside a family. */
export async function reportFamilyPrayed() {
  if (!current) return;
  await call('/api/family/prayed', { day: nightKey() }).catch(() => {});
  refreshFamily().catch(() => {});
}

export const familyInviteLink = (f: Family) => `${SITE_URL}/f/${f.inviteCode}`;
export const familyInviteMessage = (f: Family, myName: string) =>
  `${myName ? `${myName} invited you` : 'You are invited'} to join ${f.name} on Joanna, so we can pray for each other by name every night 🙏 ${familyInviteLink(f)}\n\nOr open Joanna → Family → Join a family, and enter ${f.inviteCode}`;

/** For tonight's prayer: everyone else in the family, and the family's open requests. */
export function familyForPrayer() {
  if (!current) return null;
  const others = current.members.filter((m) => !m.isMe);
  return {
    members: others.map((m) => ({ name: m.name, relation: m.relation ?? 'Family' })),
    requests: current.requests
      .filter((r) => r.status === 'open')
      .slice(0, 3)
      .map((r) => ({
        title: r.title,
        details: [r.details, r.mine ? null : `asked by ${r.authorName}, from the family`].filter(Boolean).join('; ') || undefined,
        forWhom: [],
        date: r.until ?? undefined,
      })),
  };
}
