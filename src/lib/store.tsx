import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { FamilyMember, PrayerRequest, Profile } from './types';

const PROFILE_KEY = 'joanna.profile.v1';
const REQUESTS_KEY = 'joanna.requests.v1';

export const emptyProfile: Profile = {
  name: '',
  family: [],
  intentions: [],
  tradition: 'christian',
  onboarded: false,
  morningReminderHour: 7,
};

export function newId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

type Store = {
  ready: boolean;
  profile: Profile;
  requests: PrayerRequest[];
  updateProfile: (patch: Partial<Profile>) => void;
  addFamily: (name: string, relation: string) => void;
  removeFamily: (id: string) => void;
  updateFamily: (id: string, patch: { name?: string; relation?: string }) => void;
  addRequest: (r: Omit<PrayerRequest, 'id' | 'createdAt' | 'status' | 'prayedCount' | 'prayedNames'>) => PrayerRequest;
  updateRequest: (id: string, patch: Partial<PrayerRequest>) => void;
  markAnswered: (id: string, note?: string) => void;
  replaceAll: (profile: Profile, requests: PrayerRequest[]) => void;
  reset: () => Promise<void>;
};

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [requests, setRequests] = useState<PrayerRequest[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const [p, r] = await Promise.all([AsyncStorage.getItem(PROFILE_KEY), AsyncStorage.getItem(REQUESTS_KEY)]);
        if (p) setProfile({ ...emptyProfile, ...JSON.parse(p) });
        if (r) setRequests(JSON.parse(r));
      } catch {
        // First launch or unreadable storage: start fresh.
      } finally {
        setReady(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile)).catch(() => {});
  }, [profile, ready]);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(REQUESTS_KEY, JSON.stringify(requests)).catch(() => {});
  }, [requests, ready]);

  const updateProfile = useCallback((patch: Partial<Profile>) => setProfile((p) => ({ ...p, ...patch })), []);

  const addFamily = useCallback((name: string, relation: string) => {
    const member: FamilyMember = { id: newId(), name: name.trim(), relation: relation.trim() };
    if (!member.name) return;
    setProfile((p) => ({ ...p, family: [...p.family, member] }));
  }, []);

  const removeFamily = useCallback((id: string) => {
    setProfile((p) => ({ ...p, family: p.family.filter((f) => f.id !== id) }));
  }, []);

  const updateFamily = useCallback((id: string, patch: { name?: string; relation?: string }) => {
    setProfile((p) => ({
      ...p,
      family: p.family.map((f) =>
        f.id === id
          ? { ...f, name: patch.name?.trim() || f.name, relation: patch.relation?.trim() || f.relation }
          : f,
      ),
    }));
  }, []);

  const addRequest: Store['addRequest'] = useCallback((r) => {
    const created: PrayerRequest = {
      ...r,
      id: newId(),
      createdAt: new Date().toISOString(),
      status: 'open',
      prayedCount: 0,
      prayedNames: [],
    };
    setRequests((rs) => [created, ...rs]);
    return created;
  }, []);

  const updateRequest = useCallback((id: string, patch: Partial<PrayerRequest>) => {
    setRequests((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, []);

  const markAnswered = useCallback((id: string, note?: string) => {
    setRequests((rs) =>
      rs.map((r) => (r.id === id ? { ...r, status: 'answered', answeredNote: note, answeredAt: new Date().toISOString() } : r)),
    );
  }, []);

  const replaceAll = useCallback((p: Profile, r: PrayerRequest[]) => {
    setProfile({ ...emptyProfile, ...p });
    setRequests(r);
  }, []);

  const reset = useCallback(async () => {
    await AsyncStorage.removeMany([PROFILE_KEY, REQUESTS_KEY]);
    setProfile(emptyProfile);
    setRequests([]);
  }, []);

  const value = useMemo(
    () => ({ ready, profile, requests, updateProfile, addFamily, removeFamily, updateFamily, addRequest, updateRequest, markAnswered, replaceAll, reset }),
    [ready, profile, requests, updateProfile, addFamily, removeFamily, updateFamily, addRequest, updateRequest, markAnswered, replaceAll, reset],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const s = useContext(StoreContext);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

/** Display name for a family member id, or the user's own name for 'me'. */
export function whoName(profile: Profile, id: string) {
  if (id === 'me') return profile.name || 'me';
  return profile.family.find((f) => f.id === id)?.name ?? '';
}
