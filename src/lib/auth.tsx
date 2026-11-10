import { GoogleSignin, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import type { Session } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import Purchases from 'react-native-purchases';

import { API_URL } from './api';
import { useStore } from './store';
import { authConfigured, supabase } from './supabase';
import type { PrayerRequest, Profile } from './types';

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

/** Tie RevenueCat purchases to the account, so the subscription follows the person to any phone. */
async function identifyPurchases(userId: string | null) {
  try {
    if (!(await Purchases.isConfigured())) return;
    if (userId) await Purchases.logIn(userId);
    else if (!(await Purchases.isAnonymous())) await Purchases.logOut();
  } catch {
    // Purchases still work anonymously; Restore purchase covers the rest.
  }
}

function mergeRequests(local: PrayerRequest[], remote: PrayerRequest[]) {
  const byId = new Map<string, PrayerRequest>();
  for (const r of local) byId.set(r.id, r);
  for (const r of remote) byId.set(r.id, r); // the saved copy wins
  return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const { ready, profile, requests, replaceAll } = useStore();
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

  // When someone signs in: link purchases, then pull their saved prayers (or save this phone's).
  useEffect(() => {
    setSynced(false);
    identifyPurchases(userId);
    if (!userId || !ready) return;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from('user_data').select('profile, requests').eq('user_id', userId).maybeSingle();
      if (cancelled) return;
      const local = latest.current;
      const remoteProfile = data?.profile as Profile | undefined;
      if (remoteProfile?.onboarded) {
        replaceAll(
          { ...local.profile, ...remoteProfile, onboarded: true },
          mergeRequests(local.requests, (data?.requests as PrayerRequest[] | undefined) ?? []),
        );
        setRestoredProfile(true);
      } else {
        await supabase.from('user_data').upsert({ user_id: userId, profile: local.profile, requests: local.requests, updated_at: new Date().toISOString() });
      }
      if (!cancelled) setSynced(true);
    })().catch(() => !cancelled && setSynced(true));
    return () => {
      cancelled = true;
    };
  }, [userId, ready, replaceAll]);

  // After that, keep the account up to date as things change (a moment after the last change).
  useEffect(() => {
    if (!userId || !synced) return;
    const t = setTimeout(() => {
      supabase
        .from('user_data')
        .upsert({ user_id: userId, profile, requests, updated_at: new Date().toISOString() })
        .then(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [userId, synced, profile, requests]);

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

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    GoogleSignin.signOut().catch(() => {});
    setRestoredProfile(false);
  }, []);

  const deleteAccount = useCallback(async () => {
    const token = session?.access_token;
    if (!token) return;
    const res = await fetch(`${API_URL}/api/account`, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`Could not delete the account (${res.status})`);
    await supabase.auth.signOut().catch(() => {});
    GoogleSignin.revokeAccess().catch(() => {});
    setRestoredProfile(false);
  }, [session]);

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
