import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CandleRow } from '@/components/candle-row';
import { Button, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { SITE_URL } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { usePurchases } from '@/lib/purchases';
import { scheduleDailyReminders } from '@/lib/reminders';
import { useStore } from '@/lib/store';

// Kept short so the whole plans screen fits without scrolling.
const PERKS = [
  'A new prayer every night, naming the people you love',
  'Sleep prayers of about 25 minutes',
  'Bedtime prayers for your children',
  'Pray now, whenever you need it',
];

const APPLE_EULA = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const STORE_ACCOUNT = Platform.OS === 'android' ? 'Google Play account' : 'Apple ID';

function perPeriod(pkg: PurchasesPackage) {
  if (pkg.packageType === 'ANNUAL') return `${pkg.product.priceString}/year`;
  if (pkg.packageType === 'MONTHLY') return `${pkg.product.priceString}/month`;
  if (pkg.packageType === 'WEEKLY') return `${pkg.product.priceString}/week`;
  return pkg.product.priceString;
}

function planLabel(pkg: PurchasesPackage) {
  const t = pkg.packageType;
  if (t === 'ANNUAL') return 'Yearly';
  if (t === 'MONTHLY') return 'Monthly';
  if (t === 'WEEKLY') return 'Weekly';
  return pkg.product.title;
}

/**
 * Joanna's plans. Joanna needs a subscription, with a 7-day free trial:
 *  - after the first prayer in onboarding (no "Not now"); sign-in comes after the plans,
 *  - from='gate': opened by the app when there is no active subscription (no "Not now"),
 *  - from='app': opened from a button inside the app, so it can be closed.
 */
export default function Paywall() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { profile, updateProfile } = useStore();
  const { session } = useAuth();
  const { configured, isPremium, packages, purchase, restore } = usePurchases();
  const [selected, setSelected] = useState<PurchasesPackage | null>(null);
  const [buying, setBuying] = useState(false);

  useEffect(() => {
    track('plans_shown', { from: from ?? 'setup' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selected && packages.length) setSelected(packages.find((p) => p.packageType === 'ANNUAL') ?? packages[0]);
  }, [packages, selected]);

  const finish = async () => {
    if (from === 'app') {
      router.back();
      return;
    }
    updateProfile({ onboarded: true });
    // Setup: after the plans comes sign-in (optional), unless they are already signed in.
    // Setup counts as done from here, so closing the app on the sign-in screen never sends them
    // back through the welcome steps. A purchase made before signing in moves to the account
    // when they sign in (RevenueCat logIn, in lib/auth).
    if (from !== 'gate' && !session) {
      router.replace({ pathname: '/onboarding/account', params: { from: 'setup' } });
      return;
    }
    scheduleDailyReminders(profile).catch(() => {});
    router.replace('/');
  };

  // A subscription that arrives while the plans are showing (a slow connection, a renewal, or
  // Family Sharing) lets them straight in.
  useEffect(() => {
    if (isPremium && from !== 'app') finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPremium]);

  const buy = async () => {
    if (!configured || !selected) {
      Alert.alert('Purchases not set up yet', 'Add your RevenueCat key to enable subscriptions.');
      return;
    }
    const plan = { period: selected.packageType, trial: !!selected.product.introPrice, from: from ?? 'setup' };
    track('purchase_started', plan);
    setBuying(true);
    const ok = await purchase(selected);
    setBuying(false);
    track(ok ? 'purchase_done' : 'purchase_failed', plan);
    if (ok) finish();
  };

  const onRestore = async () => {
    const ok = await restore();
    if (ok) track('restore_done');
    if (ok) finish();
    else Alert.alert('Nothing to restore', `We could not find an active subscription for this ${STORE_ACCOUNT}.`);
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      {/* One screen: it only scrolls on the smallest phones or with very large text. */}
      <ScrollView contentContainerStyle={styles.page} bounces={false}>
        <View style={{ gap: 14 }}>
          <View style={styles.topRow}>
            <Txt variant="caption" color={Colors.moonSoft} style={{ letterSpacing: 0.6, fontFamily: Fonts.sansBold }}>JOANNA PREMIUM</Txt>
            {from === 'app' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Not now"
                onPress={() => {
                  track('plans_closed', { from: from ?? 'setup' });
                  finish();
                }} hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Txt variant="small" color={Colors.moonSoft}>Not now</Txt>
              </Pressable>
            ) : null}
          </View>
          <Text style={styles.heading}>Prayers for your family, by name, every night</Text>
          <View style={{ gap: 8 }}>
            {PERKS.map((perk) => (
              <View key={perk} style={styles.perk}>
                <Text style={styles.tick}>✓</Text>
                <Txt variant="small" color={Colors.moon} style={{ flex: 1 }}>{perk}</Txt>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.counts}>
          <CandleRow />
          <Text style={styles.countsTitle}>Every prayer counts</Text>
          <Txt variant="small" color={Colors.moonSoft} style={{ textAlign: 'center' }}>Praying consistently brings your prayers to life.</Txt>
        </View>

        <View style={{ gap: 10 }}>
          {packages.map((pkg) => {
            const on = selected?.identifier === pkg.identifier;
            const annual = pkg.packageType === 'ANNUAL';
            return (
              <Pressable
                key={pkg.identifier}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => {
                  track('plan_selected', { period: pkg.packageType });
                  setSelected(pkg);
                }}
                style={[styles.plan, on ? styles.planOn : styles.planOff]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt style={{ fontFamily: Fonts.sansBold }} color={Colors.moon}>{planLabel(pkg)}</Txt>
                  <Txt variant="caption" color={Colors.moonSoft}>
                    {pkg.product.introPrice ? `7 days free, then ${perPeriod(pkg)}` : perPeriod(pkg)}
                  </Txt>
                </View>
                {annual ? (
                  <View style={styles.best}>
                    <Txt variant="caption" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>Best value</Txt>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
          {!packages.length ? (
            <Txt variant="small" color={Colors.moonSoft}>
              {configured ? 'Loading plans…' : 'Plans appear here once RevenueCat is connected.'}
            </Txt>
          ) : null}
        </View>

        <View style={{ gap: 8 }}>
          <Button title={selected?.product.introPrice ? 'Start free trial' : 'Continue'} kind="light" onPress={buy} loading={buying} />
          <Text style={styles.legal}>
            {selected
              ? `${selected.product.introPrice ? 'Free for 7 days, then ' : ''}${perPeriod(selected)}. Charged to your ${STORE_ACCOUNT}. Renews automatically, cancel anytime.`
              : `Charged to your ${STORE_ACCOUNT}. Renews automatically, cancel anytime.`}
          </Text>
          <View style={styles.links}>
            <Pressable accessibilityRole="button" onPress={onRestore} style={styles.link}>
              <Txt variant="caption" color={Colors.moon} style={{ textDecorationLine: 'underline' }}>Restore</Txt>
            </Pressable>
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(APPLE_EULA)} style={styles.link}>
              <Txt variant="caption" color={Colors.moon} style={{ textDecorationLine: 'underline' }}>Terms of Use</Txt>
            </Pressable>
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`${SITE_URL}/privacy`)} style={styles.link}>
              <Txt variant="caption" color={Colors.moon} style={{ textDecorationLine: 'underline' }}>Privacy</Txt>
            </Pressable>
            {from === 'gate' ? (
              <Pressable accessibilityRole="button" onPress={() => router.push('/settings')} style={styles.link}>
                <Txt variant="caption" color={Colors.moon} style={{ textDecorationLine: 'underline' }}>Account</Txt>
              </Pressable>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.night },
  page: { flexGrow: 1, justifyContent: 'space-between', gap: 18, paddingHorizontal: 24, paddingTop: 8, paddingBottom: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  heading: { fontFamily: Fonts.serifMedium, fontSize: 26, lineHeight: 33, color: Colors.moon },
  perk: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  tick: { color: Colors.moon, fontSize: 15, lineHeight: 20, width: 16 },
  counts: { alignItems: 'center', gap: 6 },
  countsTitle: { fontFamily: Fonts.serifMedium, fontSize: 19, lineHeight: 25, color: Colors.moon, marginTop: 8 },
  plan: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 16, borderRadius: 16 },
  planOn: { borderWidth: 2, borderColor: Colors.moon, backgroundColor: Colors.nightRaised },
  planOff: { borderWidth: 1, borderColor: '#5A6288' },
  best: { backgroundColor: Colors.moon, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
  // The fine print: small, dim and a little below the button.
  legal: { fontFamily: Fonts.sans, fontSize: 12, lineHeight: 16, color: '#A8988A', textAlign: 'center', marginTop: 6 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 18 },
  link: { minHeight: 44, justifyContent: 'center' },
});
