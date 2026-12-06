import 'react-native-url-polyfill/auto';

import { DancingScript_500Medium } from '@expo-google-fonts/dancing-script';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { Lora_400Regular, Lora_400Regular_Italic, Lora_500Medium, Lora_500Medium_Italic } from '@expo-google-fonts/lora';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack, useGlobalSearchParams, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { Colors } from '@/constants/theme';
import { screen } from '@/lib/analytics';
import { API_URL } from '@/lib/api';
import { configureAudio } from '@/lib/audio';
import { AuthProvider } from '@/lib/auth';
import { christmasReady, restoreIconAfterSeason } from '@/lib/christmas';
import { loadTonightCircles } from '@/lib/circles';
import { startMeta } from '@/lib/meta';
import { PurchaseProvider, useLocked } from '@/lib/purchases';
import { registerForPush } from '@/lib/reminders';
import { StoreProvider, useStore } from '@/lib/store';

SplashScreen.preventAutoHideAsync();

function useNotificationRouting() {
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const open = response.notification.request.content.data?.open;
      if (typeof open === 'string') router.push(open as never);
    });
    return () => sub.remove();
  }, []);
}

// Screens someone without a subscription may still open: the welcome steps and the plans, and
// Settings (to sign in, restore or delete their account). Everything else, however it is opened
// (a notification, an invite link, a joanna:// link), goes to the plans.
const OPEN_WITHOUT_SUBSCRIPTION = new Set(['onboarding', 'settings']);

function usePaywallGuard(ready: boolean) {
  const { profile } = useStore();
  const locked = useLocked();
  const segments = useSegments() as string[];
  const params = useGlobalSearchParams<{ first?: string; kind?: string }>();
  const top = segments[0];
  useEffect(() => {
    if (!ready || !locked || top === undefined || top === '(tabs)') return; // the tabs guard themselves
    if (OPEN_WITHOUT_SUBSCRIPTION.has(top)) return;
    // The one free first prayer, at the end of the welcome steps, before the plans.
    if (top === 'player' && params.first === '1' && params.kind === 'night' && !profile.onboarded) return;
    if (!profile.onboarded) router.replace('/onboarding');
    else router.replace({ pathname: '/onboarding/paywall', params: { from: 'gate' } });
  }, [ready, locked, top, params.first, params.kind, profile.onboarded]);
}

/** One screen view per route, named by the route (like "onboarding/paywall"), never by its ids or tokens. */
function useScreenViews() {
  const segments = useSegments() as string[];
  const name = segments.filter((s) => !s.startsWith('(')).join('/') || 'home';
  useEffect(() => {
    screen(name);
  }, [name]);
}

function Root() {
  const { ready } = useStore();
  const [fontsLoaded] = useFonts({
    Lora_400Regular,
    Lora_400Regular_Italic,
    Lora_500Medium,
    Lora_500Medium_Italic,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    DancingScript_500Medium,
  });
  useNotificationRouting();
  useScreenViews();
  usePaywallGuard(ready && fontsLoaded);

  useEffect(() => {
    configureAudio();
    // Meta SDK, so Meta can count installs from its ads.
    startMeta();
    // Wake the prayer server early so the first prayer starts faster.
    fetch(`${API_URL}/health`).catch(() => {});
    // Keep the "someone prayed for you" address up to date (only if notifications are already allowed).
    registerForPush().catch(() => {});
    loadTonightCircles().catch(() => {});
    // After 6 January, put the usual app icon back (after any preview date is loaded).
    christmasReady()
      .then(() => restoreIconAfterSeason())
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (ready && fontsLoaded) SplashScreen.hideAsync();
  }, [ready, fontsLoaded]);

  if (!ready || !fontsLoaded) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: Colors.parchment } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="player" options={{ presentation: 'fullScreenModal', contentStyle: { backgroundColor: Colors.nightDeep } }} />
        <Stack.Screen name="kids-start" options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: '#20264a' } }} />
        <Stack.Screen name="kids-player" options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: '#20264a' } }} />
        <Stack.Screen name="request/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="share-verse" options={{ presentation: 'modal' }} />
        <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
        <Stack.Screen name="history" options={{ presentation: 'modal' }} />
        <Stack.Screen name="kids-progress" options={{ presentation: 'modal' }} />
        <Stack.Screen name="recap" options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: '#11152f' } }} />
        <Stack.Screen name="circle/[id]" />
        <Stack.Screen name="circle/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="circle/guidelines" options={{ presentation: 'modal' }} />
        <Stack.Screen name="circle/ask" options={{ presentation: 'modal' }} />
        <Stack.Screen
          name="circle/code"
          options={{ presentation: 'formSheet', sheetAllowedDetents: [0.45], sheetGrabberVisible: true, sheetCornerRadius: 24 }}
        />
        <Stack.Screen
          name="circle/start"
          options={{ presentation: 'formSheet', sheetAllowedDetents: [0.55], sheetGrabberVisible: true, sheetCornerRadius: 24 }}
        />
        <Stack.Screen
          name="streak"
          options={{ presentation: 'formSheet', sheetAllowedDetents: [0.85], sheetGrabberVisible: true, sheetCornerRadius: 24, contentStyle: { backgroundColor: Colors.parchment } }}
        />
        <Stack.Screen name="join/[code]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="family-new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="journal-write" options={{ presentation: 'modal' }} />
        <Stack.Screen name="let-go" options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: '#0f0d14' } }} />
        <Stack.Screen name="family-request" options={{ presentation: 'modal' }} />
        <Stack.Screen name="family-join/[code]" options={{ presentation: 'modal' }} />
        <Stack.Screen
          name="family-code"
          options={{ presentation: 'formSheet', sheetAllowedDetents: [0.45], sheetGrabberVisible: true, sheetCornerRadius: 24 }}
        />
        <Stack.Screen name="verse-picker" options={{ presentation: 'modal' }} />
        <Stack.Screen name="christmas" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <StoreProvider>
      <PurchaseProvider>
        <AuthProvider>
          <Root />
        </AuthProvider>
      </PurchaseProvider>
    </StoreProvider>
  );
}
