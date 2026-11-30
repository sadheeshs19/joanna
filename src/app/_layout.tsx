import 'react-native-url-polyfill/auto';

import { DancingScript_500Medium } from '@expo-google-fonts/dancing-script';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { Lora_400Regular, Lora_400Regular_Italic, Lora_500Medium, Lora_500Medium_Italic } from '@expo-google-fonts/lora';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { Colors } from '@/constants/theme';
import { API_URL } from '@/lib/api';
import { configureAudio } from '@/lib/audio';
import { AuthProvider } from '@/lib/auth';
import { christmasReady, restoreIconAfterSeason } from '@/lib/christmas';
import { loadTonightCircles } from '@/lib/circles';
import { PurchaseProvider } from '@/lib/purchases';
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

  useEffect(() => {
    configureAudio();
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
