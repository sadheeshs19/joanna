import * as AppleAuthentication from 'expo-apple-authentication';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { useAuth, type SignInResult } from '@/lib/auth';
import { scheduleDailyReminders } from '@/lib/reminders';
import { useStore } from '@/lib/store';

/** Optional sign-in: keeps the journal, family and subscription safe across phones. */
export default function Account() {
  const { returning, from } = useLocalSearchParams<{ returning?: string; from?: string }>();
  const isReturning = returning === '1';
  const fromSettings = from === 'settings' || from === 'circles'; // opened as a sheet from inside the app
  const afterPlans = from === 'setup'; // the last step of setup, right after the plans
  const { profile } = useStore();
  const { configured, session, synced, restoredProfile, appleAvailable, googleAvailable, signInWithApple, signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const [waiting, setWaiting] = useState(false);
  const where = fromSettings ? 'settings' : isReturning ? 'returning' : afterPlans ? 'setup' : 'other';

  useEffect(() => {
    track('sign_in_shown', { from: where });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const next = () => {
    if (fromSettings) router.back();
    else if (isReturning) router.replace('/onboarding/name');
    else if (afterPlans) {
      // Setup: first prayer, plans, then this. Signed in or "Not now", they're in.
      scheduleDailyReminders(profile).catch(() => {});
      router.replace('/');
    }
    // An older route here (no "from"): on to the plans, which send them on.
    else router.replace('/onboarding/paywall');
  };

  // After signing in, wait for saved prayers to load, then go to the right place.
  useEffect(() => {
    if (!waiting || !session || !synced) return;
    setWaiting(false);
    if (restoredProfile && profile.onboarded && !fromSettings) {
      scheduleDailyReminders(profile).catch(() => {});
      router.replace('/');
    } else next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, session, synced, restoredProfile, profile.onboarded]);

  const run = async (which: 'apple' | 'google', fn: () => Promise<SignInResult>) => {
    setBusy(which);
    try {
      if ((await fn()) === 'ok') {
        track('signed_in', { with: which, from: where });
        setWaiting(true);
      }
    } catch (e) {
      Alert.alert('Could not sign in', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={{ alignItems: 'flex-end', minHeight: 44 }}>
        {isReturning || fromSettings ? (
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.skip}>
            <Txt variant="small" color={Colors.moonSoft}>{fromSettings ? 'Close' : 'Back'}</Txt>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              track('sign_in_skipped', { from: where });
              next();
            }}
            style={styles.skip}
          >
            <Txt variant="small" color={Colors.moonSoft}>Not now</Txt>
          </Pressable>
        )}
      </View>

      <View style={{ gap: 14 }}>
        <Text style={styles.heading}>{isReturning ? 'Welcome back' : 'Keep your prayers safe'}</Text>
        <Txt color={Colors.moonMuted}>
          {isReturning
            ? 'Sign in to bring back your family, your prayers and your subscription.'
            : 'Sign in so your family, your prayers and your subscription come with you to any new phone.'}
        </Txt>
      </View>

      <View style={{ gap: 12 }}>
        {waiting ? (
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', minHeight: 52 }}>
            <ActivityIndicator color={Colors.moon} />
            <Txt color={Colors.moonMuted}>Loading your prayers…</Txt>
          </View>
        ) : null}
        {!configured ? <Txt variant="small" color={Colors.moonSoft}>Sign-in is not set up in this build yet.</Txt> : null}
        {appleAvailable ? (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
            cornerRadius={26}
            style={{ height: 52, opacity: busy || waiting ? 0.6 : 1 }}
            onPress={() => !busy && !waiting && run('apple', signInWithApple)}
          />
        ) : null}
        {googleAvailable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue with Google"
            disabled={!!busy || waiting}
            onPress={() => run('google', signInWithGoogle)}
            style={[styles.google, (busy || waiting) && { opacity: 0.6 }]}>
            {busy === 'google' ? (
              <ActivityIndicator color={Colors.night} />
            ) : (
              <>
                <Text style={styles.g}>G</Text>
                <Text style={styles.googleText}>Continue with Google</Text>
              </>
            )}
          </Pressable>
        ) : null}
        <Txt variant="caption" color={Colors.moonSoft} style={{ textAlign: 'center' }}>
          We only use your account to save your prayers. No posts, no ads.
        </Txt>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.night, paddingHorizontal: 24, paddingBottom: 32, justifyContent: 'space-between' },
  skip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  heading: { fontFamily: Fonts.serifMedium, fontSize: 30, lineHeight: 38, color: Colors.moon },
  google: { height: 52, borderRadius: 26, backgroundColor: Colors.moon, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  g: { fontFamily: Fonts.sansBold, fontSize: 18, color: '#4285F4' },
  googleText: { fontFamily: Fonts.sansMedium, fontSize: 17, color: '#1F1F1F' },
});
