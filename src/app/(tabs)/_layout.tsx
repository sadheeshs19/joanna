import { Redirect } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { useEffect } from 'react';

import { Colors, Fonts } from '@/constants/theme';
import { askTrackingOnce } from '@/lib/meta';
import { useLocked, usePurchases } from '@/lib/purchases';
import { useStore } from '@/lib/store';

export default function TabsLayout() {
  const { profile } = useStore();
  const locked = useLocked();
  const { isPremium } = usePurchases();
  // Once the person is past setup and has a subscription or trial: ask Apple's tracking question once.
  const inApp = profile.onboarded && isPremium;
  useEffect(() => {
    if (!inApp) return;
    const t = setTimeout(() => {
      askTrackingOnce();
    }, 1500);
    return () => clearTimeout(t);
  }, [inApp]);
  if (!profile.onboarded) return <Redirect href="/onboarding" />;
  // Joanna needs a subscription (with a 7-day free trial). The root layout also guards every other screen.
  if (locked) return <Redirect href={{ pathname: '/onboarding/paywall', params: { from: 'gate' } }} />;

  return (
    <NativeTabs
      backgroundColor={Colors.paper}
      tintColor={Colors.night}
      labelStyle={{ default: { fontFamily: Fonts.sansMedium, color: Colors.brown }, selected: { fontFamily: Fonts.sansBold, color: Colors.night } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="circles">
        <NativeTabs.Trigger.Label>Circles</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'circle.hexagongrid', selected: 'circle.hexagongrid.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="journal">
        <NativeTabs.Trigger.Label>Journal</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'book.closed', selected: 'book.closed.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="bible">
        <NativeTabs.Trigger.Label>Bible</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'text.book.closed', selected: 'text.book.closed.fill' }} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="family">
        <NativeTabs.Trigger.Label>Family</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
