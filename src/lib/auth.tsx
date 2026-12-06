import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import type { Session } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import Purchases from 'react-native-purchases';

import { API_URL, setPurchaseUser } from './api';
import { useStore } from './store';
import { authConfigured, supabase } from './supabase';
import type { JournalEntry, PrayerRequest, Profile } from './types';
import { identify } from './analytics';

const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';

if (GOOGLE_WEB_CLIENT_ID) {
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID || undefined });
}

export type SignInResult = 'ok' | 'cancelled';

type Auth = {
  configured: boolean;
  session: Session | null;
  email: string | null;
  appleAvailable: boolean;
  googleAvailable: boolean;
  /** True after sign-in when this account already had prayers saved (so onboarding can be skipped). */
  restoredProfile: boolean;
  /** Saved prayers for the signed-in account have been loaded (or this phone's were saved). */
  synced: boolean;
  signInWithApple: () => Promise<SignInResult>;
  signInWithGoogle: () => Promise<SignInResult>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

/**
 * Tie RevenueCat purchases to the account, so the subscription follows the person to any phone.
 * Setup shows the plans before sign-in, so a trial is often bought on RevenueCat's anonymous id
 * first. logIn then moves it to the account: a new account takes over the anonymous id (alias),
 * an existing one gets the purchase transferred (RevenueCat's default "Transfer to new App User ID").
 * If logIn fails (offline), it runs again the next time the app comes to the front.
 */
async function identifyPurchases(userId: string | null) {
  try {
    if (!(await Purchases.isConfigured())) return;
    if (userId) await Purchases.logIn(userId);
    else if (!(await Purchases.isAnonymous())) await Purchases.logOut();
    // The prayer server checks the subscription by this id, so send the current one.
    setPurchaseUser(await Purchases.getAppUserID());
  } catch {
    // Purchases still work anonymously; Restore purchase covers the rest.
  }
}

/** Everyone from both lists, without duplicates (same name and relation counts as the same person). */
/** Journal entries from both copies: the newer edit of each wins, newest first. */
function mergeJournal(local: JournalEntry[], remote: JournalEntry[]) {
  const byId = new Map<string, JournalEntry>();
  for (const e of [...remote, ...local]) {
    const have = byId.get(e.id);
    if (!have || (e.updatedAt ?? e.createdAt) > (have.updatedAt ?? have.createdAt)) byId.set(e.id, e);
  }
  return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Nights prayed from both copies (YYYY-MM-DD), oldest first, kept to the last 400. */
function mergeNights(local?: string[], remote?: string[]) {
  return [...new Set([...(remote ?? []), ...(local ?? [])])].sort().slice(-400);
}

function mergeKidsNights(local?: Profile['kidsNights'], remote?: Profile['kidsNights']) {
  const out: Record<string, string[]> = { ...(remote ?? {}) };
  for (const [child, nights] of Object.entries(local ?? {})) out[child] = mergeNights(nights, out[child]);
  return out;
}

function mergeFamily(local: Profile['family'], remote: Profile['family']) {
  const key = (f: Profile['family'][number]) => `${f.name.trim().toLowerCase()}|${f.relation.trim().toLowerCase()}`;
  const seen = new Set(remote.map(key));
  return [...remote, ...local.filter((f) => !seen.has(key(f)))];
}

function mergeRequests(local: PrayerRequest[], remote: PrayerRequest[]) {
  const byId = new Map<string, PrayerRequest>();
  for (const r of local) byId.set(r.id, r);
  for (const r of remote) byId.set(r.id, r); // the saved copy wins
  return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { ready, profile, requests, replaceAll, reset } = useStore();
  const [session, setSession] = useState<Session | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [restoredProfile, setRestoredProfile] = useState(false);
  const [synced, setSynced] = useState(false); // cloud data pulled for the current user
  const latest = useRef({ profile, requests });
  latest.current = { profile, requests };

  useEffect(() => {
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAppleAvailable).catch(() => {});
  }, []);

  useEffect(() => {
    if (!authConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;

  // ---- Sync ------------------------------------------------------------------
  // The account copy and this phone's copy are kept the same:
  // - when someone signs in (or opens the app signed in), the account copy is loaded,
  //   unless this phone has changes that never reached the account (e.g. made offline);
  // - after that, every change is saved to the account a moment later.
  const dirtyKey = userId ? `joanna.sync.dirty.${userId}` : null;
  const lastSig = useRef<string | null>(null);
  const applyingRemote = useRef(false);
  const [attempt, setAttempt] = useState(0);

  const push = useCallback(async (uid: string, p: Profile, r: PrayerRequest[]) => {
    const { error } = await supabase.from('user_data').upsert({ user_id: uid, profile: p, requests: r, updated_at: new Date().toISOString() });
    if (!error) await AsyncStorage.removeItem(`joanna.sync.dirty.${uid}`).catch(() => {});
    return !error;
  }, []);

  // Load the account copy after signing in. If it fails (no internet), try again when the app comes back.
  useEffect(() => {
    setSynced(false);
    lastSig.current = null;
    identifyPurchases(userId);
    identify(userId);
    if (!userId || !ready) return;
    let cancelled = false;
    (async () => {
      const local = latest.current;
      const dirty = (await AsyncStorage.getItem(`joanna.sync.dirty.${userId}`).catch(() => null)) === '1';
      if (dirty && local.profile.onboarded) {
        // This phone has newer changes than the account: save them first.
        if (!(await push(userId, local.profile, local.requests))) throw new Error('offline');
      } else {
        const { data, error } = await supabase.from('user_data').select('profile, requests').eq('user_id', userId).maybeSingle();
        if (error) throw error;
        if (cancelled) return;
        const remoteProfile = data?.profile as Profile | undefined;
        if (remoteProfile?.onboarded) {
          applyingRemote.current = true;
          replaceAll(
            {
              ...local.profile,
              ...remoteProfile,
              name: remoteProfile.name || local.profile.name,
              family: mergeFamily(local.profile.family, remoteProfile.family ?? []),
              intentions: [...new Set([...(remoteProfile.intentions ?? []), ...local.profile.intentions])],
              journal: mergeJournal(local.profile.journal ?? [], remoteProfile.journal ?? []),
              // nights prayed on this phone before signing in still count toward the streak
              prayedNights: mergeNights(local.profile.prayedNights, remoteProfile.prayedNights),
              kidsNights: mergeKidsNights(local.profile.kidsNights, remoteProfile.kidsNights),
              heardNights: { ...(local.profile.heardNights ?? {}), ...(remoteProfile.heardNights ?? {}) },
              celebrated: [...new Set([...(local.profile.celebrated ?? []), ...(remoteProfile.celebrated ?? [])])],
              onboarded: true,
            },
            mergeRequests(local.requests, (data?.requests as PrayerRequest[] | undefined) ?? []),
          );
          setRestoredProfile(true);
        } else if (!(await push(userId, local.profile, local.requests))) {
          throw new Error('offline');
        }
      }
      if (!cancelled) setSynced(true);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId, ready, replaceAll, push, attempt]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') setAttempt((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  // Remember that this phone has unsaved changes, so they are never overwritten by an older account copy.
  useEffect(() => {
    if (!dirtyKey || !ready) return;
    const sig = JSON.stringify([profile, requests]);
    if (lastSig.current === null) {
      lastSig.current = sig;
      return;
    }
    if (sig === lastSig.current) return;
    lastSig.current = sig;
    if (applyingRemote.current) {
      applyingRemote.current = false;
      return;
    }
    AsyncStorage.setItem(dirtyKey, '1').catch(() => {});
  }, [dirtyKey, ready, profile, requests]);

  // Save changes to the account a moment after the last change.
  useEffect(() => {
    if (!userId || !synced) return;
    const t = setTimeout(() => {
      push(userId, profile, requests).catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [userId, synced, profile, requests, push]);

  const signInWithApple = useCallback(async (): Promise<SignInResult> => {
    const rawNonce = Crypto.randomUUID();
    const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
    let credential: AppleAuthentication.AppleAuthenticationCredential;
    try {
      credential = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
        nonce: hashedNonce,
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return 'cancelled';
      throw e;
    }
    if (!credential.identityToken) throw new Error('Apple did not return a sign-in token');
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce: rawNonce });
    if (error) throw error;
    // Apple shares the name only the first time; use it if we don't have one yet.
    const given = credential.fullName?.givenName;
    if (given && !latest.current.profile.name) replaceAll({ ...latest.current.profile, name: given }, latest.current.requests);
    return 'ok';
  }, [replaceAll]);

  const signInWithGoogle = useCallback(async (): Promise<SignInResult> => {
    try {
      if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const res = await GoogleSignin.signIn();
      if (res.type !== 'success') return 'cancelled';
      if (!res.data.idToken) throw new Error('Google did not return a sign-in token');
      const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: res.data.idToken });
      if (error) throw error;
      const given = res.data.user.givenName;
      if (given && !latest.current.profile.name) replaceAll({ ...latest.current.profile, name: given }, latest.current.requests);
      return 'ok';
    } catch (e) {
      if (isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) return 'cancelled';
      throw e;
    }
  }, [replaceAll]);

  /** Saves any last changes to the account, signs out and clears this phone (everything stays in the account). */
  const signOut = useCallback(async () => {
    const uid = session?.user.id;
    if (uid && synced) await push(uid, latest.current.profile, latest.current.requests).catch(() => false);
    setSynced(false);
    await supabase.auth.signOut().catch(() => {});
    GoogleSignin.signOut().catch(() => {});
    setRestoredProfile(false);
    await reset();
  }, [session, synced, push, reset]);

  const deleteAccount = useCallback(async () => {
    const token = session?.access_token;
    if (!token) return;
    const res = await fetch(`${API_URL}/api/account`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`Could not delete the account (${res.status})`);
    setSynced(false);
    await AsyncStorage.removeItem(`joanna.sync.dirty.${session.user.id}`).catch(() => {});
    await supabase.auth.signOut().catch(() => {});
    GoogleSignin.revokeAccess().catch(() => {});
    setRestoredProfile(false);
    await reset();
  }, [session, reset]);

  const value = useMemo<Auth>(
    () => ({
      configured: authConfigured,
      session,
      email: session?.user.email ?? null,
      appleAvailable: authConfigured && appleAvailable,
      googleAvailable: authConfigured && GOOGLE_WEB_CLIENT_ID.length > 0,
      restoredProfile,
      synced,
      signInWithApple,
      signInWithGoogle,
      signOut,
      deleteAccount,
    }),
    [session, appleAvailable, restoredProfile, synced, signInWithApple, signInWithGoogle, signOut, deleteAccount],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const a = useContext(AuthContext);
  if (!a) throw new Error('useAuth must be used inside AuthProvider');
  return a;
}
