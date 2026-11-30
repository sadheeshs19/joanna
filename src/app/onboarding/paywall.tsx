import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { generatePrayer, SITE_URL } from '@/lib/api';
import { usePurchases } from '@/lib/purchases';
import { scheduleDailyReminders } from '@/lib/reminders';
import { useStore } from '@/lib/store';

const SAMPLE_SECONDS = 30;

const PERKS: [string, string][] = [
  ['A new prayer every night', 'Written for you, naming each person you love and everything you ask prayer for.'],
  ['Sleep prayers, about 25 minutes', 'A slow prayer that drifts into scripture and soft sound as you fall asleep.'],
  ['Bedtime prayers for your children', 'A gentle prayer that says your child\u2019s name as you tuck them in.'],
  ['Pray now, whenever you need', 'Type what is happening and hear a prayer for it, as often as you like.'],
  ['Choose your voice', 'Joanna, Samuel or Grace, and a morning blessing to start each day.'],
  ['Every prayer, kept', 'Listen again to any prayer that meant something to you.'],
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
 *  - after the first prayer in onboarding (no "Not now"),
 *  - from='gate': opened by the app when there is no active subscription (no "Not now"),
 *  - from='app': opened from a button inside the app, so it can be closed.
 */
export default function Paywall() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  // Only the onboarding paywall plays a sample of the first prayer; elsewhere it would cost a new prayer each time.
  const withSample = !from;
  const { profile, requests, updateProfile } = useStore();
  const { configured, isPremium, packages, purchase, restore } = usePurchases();
  const [script, setScript] = useState<string | null>(null);
  const [loadingSample, setLoadingSample] = useState(withSample);
  const [selected, setSelected] = useState<PurchasesPackage | null>(null);
  const [buying, setBuying] = useState(false);
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    if (!withSample) return;
    let cancelled = false;
    generatePrayer('night', profile, requests, undefined, undefined, { first: true })
      .then((p) => {
        if (cancelled) return;
        setScript(p.script);
        if (p.audioUrl) player.replace({ uri: p.audioUrl });
      })
      .catch(() => !cancelled && setScript(null))
      .finally(() => !cancelled && setLoadingSample(false));
    return () => {
      cancelled = true;
    };
    // Generate once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The sample stops after 30 seconds.
  useEffect(() => {
    if (status.playing && status.currentTime >= SAMPLE_SECONDS) player.pause();
  }, [status.currentTime, status.playing, player]);

  useEffect(() => {
    if (!selected && packages.length) setSelected(packages.find((p) => p.packageType === 'ANNUAL') ?? packages[0]);
  }, [packages, selected]);

  const finish = async () => {
    player.pause();
    if (from === 'app') {
      router.back();
      return;
    }
    updateProfile({ onboarded: true });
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
    setBuying(true);
    const ok = await purchase(selected);
    setBuying(false);
    if (ok) finish();
  };

  const onRestore = async () => {
    const ok = await restore();
    if (ok) finish();
    else Alert.alert('Nothing to restore', `We could not find an active subscription for this ${STORE_ACCOUNT}.`);
  };

  const firstLine = script?.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
  const progress = Math.min(1, status.currentTime / SAMPLE_SECONDS);

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ gap: 20, paddingHorizontal: 24, paddingBottom: 32 }}>
        <View style={{ alignItems: 'flex-end', minHeight: 44 }}>
          {from === 'app' ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Not now" onPress={finish} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}>
              <Txt variant="small" color={Colors.moonSoft}>Not now</Txt>
            </Pressable>
          ) : null}
        </View>

        {withSample ? (
        <View style={styles.sample}>
          <Txt variant="caption" color={Colors.moonSoft}>{profile.freeNightUsed ? 'Your first prayer' : 'Your first prayer is ready'}</Txt>
          {loadingSample ? (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <ActivityIndicator color={Colors.moon} />
              <Txt color={Colors.moonMuted}>Writing a prayer for {profile.name || 'you'}…</Txt>
            </View>
          ) : (
            <Text style={styles.sampleText}>{firstLine ? `“${firstLine}…”` : 'Your prayer will be ready once you are connected.'}</Text>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={status.playing ? 'Pause sample' : 'Play sample'}
              disabled={!status.isLoaded}
              onPress={() => {
                if (status.playing) player.pause();
                else {
                  if (status.currentTime >= SAMPLE_SECONDS) player.seekTo(0);
                  player.play();
                }
              }}
              style={[styles.play, !status.isLoaded && { opacity: 0.5 }]}>
              <Text style={{ color: Colors.night, fontSize: 16 }}>{status.playing ? '❚❚' : '▶'}</Text>
            </Pressable>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${progress * 100}%` }]} />
            </View>
            <Txt variant="caption" color={Colors.moonSoft}>0:30</Txt>
          </View>
        </View>
        ) : null}

        <View style={{ gap: 10 }}>
          <Txt variant="caption" color={Colors.moonSoft} style={{ letterSpacing: 0.6, fontFamily: Fonts.sansBold }}>JOANNA PREMIUM</Txt>
          <Text style={styles.heading}>The only prayer app that prays for your family by name, every night</Text>
          {PERKS.map(([title, about]) => (
            <View key={title} style={styles.perk}>
              <Txt color={Colors.moon} style={{ fontFamily: Fonts.sansBold }}>{title}</Txt>
              <Txt variant="small" color={Colors.moonMuted}>{about}</Txt>
            </View>
          ))}
          <Txt variant="small" color={Colors.moonSoft} style={{ marginTop: 6 }}>
            Try everything free for 7 days. Cancel anytime before the trial ends and you won’t be charged.
          </Txt>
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
                onPress={() => setSelected(pkg)}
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

        <Button title={selected?.product.introPrice ? 'Start free trial' : 'Continue'} kind="light" onPress={buy} loading={buying} />
        <Pressable accessibilityRole="button" onPress={onRestore} style={{ alignItems: 'center', minHeight: 44, justifyContent: 'center' }}>
          <Txt variant="small" color={Colors.moonSoft}>Restore purchase</Txt>
        </Pressable>
        <Txt variant="caption" color={Colors.moonSoft} style={{ textAlign: 'center' }}>
          {selected
            ? `${selected.product.introPrice ? 'After the 7-day free trial, ' : ''}${perPeriod(selected)} is charged to your ${STORE_ACCOUNT}. The subscription renews automatically unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in your ${STORE_ACCOUNT} settings.`
            : `Subscriptions renew automatically unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in your ${STORE_ACCOUNT} settings.`}
        </Txt>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 20 }}>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(APPLE_EULA)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Txt variant="caption" color={Colors.moon} style={{ textDecorationLine: 'underline' }}>Terms of Use</Txt>
          </Pressable>
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`${SITE_URL}/privacy`)} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Txt variant="caption" color={Colors.moon} style={{ textDecorationLine: 'underline' }}>Privacy Policy</Txt>
          </Pressable>
          {from === 'gate' ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/settings')} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Txt variant="caption" color={Colors.moon} style={{ textDecorationLine: 'underline' }}>Account</Txt>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.night },
  sample: { backgroundColor: Colors.nightRaised, borderRadius: 20, padding: 20, gap: 14 },
  sampleText: { fontFamily: Fonts.serifItalic, fontSize: 18, lineHeight: 27, color: Colors.moon },
  play: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.moon, alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#5A6288' },
  fill: { height: 4, borderRadius: 2, backgroundColor: Colors.moon },
  heading: { fontFamily: Fonts.serifMedium, fontSize: 26, lineHeight: 34, color: Colors.moon },
  perk: { gap: 2, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: '#5A6288' },
  plan: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 16 },
  planOn: { borderWidth: 2, borderColor: Colors.moon, backgroundColor: Colors.nightRaised },
  planOff: { borderWidth: 1, borderColor: '#5A6288' },
  best: { backgroundColor: Colors.moon, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
});
