import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Pressable, ScrollView, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Snowfall } from '@/components/snowfall';
import { Button, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { SITE_URL } from '@/lib/api';
import { christmasIconOn, iconSwitchSupported, isUnwrapped, setChristmasIcon, unwrapChristmas, Xmas } from '@/lib/christmas';
import { scheduleDailyReminders } from '@/lib/reminders';
import { useStore } from '@/lib/store';

const WEEKS = [
  ['Hope', 'Nights 1–7', 'Light in the darkness and God’s promises'],
  ['Peace', 'Nights 8–14', 'The Prince of Peace, Mary’s yes and Joseph’s trust'],
  ['Joy', 'Nights 15–21', 'Mary’s song, the journey to Bethlehem, no room at the inn'],
  ['Love', 'Nights 22–24', 'God so loved the world, and the shepherds on Christmas Eve'],
] as const;

const ORB = 200;

/**
 * "Happy Christmas": the first time Joanna opens in the season, the usual navy night gathers into
 * a circle with the moon. Tapping "Happy Christmas" bursts green out of it, the moon becomes a star,
 * snow begins, and the Christmas look turns on. Then "24 Nights to Christmas" is introduced.
 * Opened again later (from the banner), it goes straight to the introduction.
 */
export default function Christmas() {
  const { width: w, height: h } = useWindowDimensions();
  const [phase, setPhase] = useState<'ask' | 'opening' | 'open'>(isUnwrapped() ? 'open' : 'ask');
  const [still, setStill] = useState(false);
  const big = Math.hypot(w, h) * 2.1; // a circle big enough to cover the screen from the orb
  const cy = h * 0.34;

  const navy = useMemo(() => new Animated.Value(phase === 'ask' ? 1 : 0), []); // 1 = covers the screen
  const green = useMemo(() => new Animated.Value(phase === 'open' ? 1 : 0), []); // 1 = covers the screen
  const askFade = useMemo(() => new Animated.Value(0), []);
  const welcomeFade = useMemo(() => new Animated.Value(phase === 'open' ? 1 : 0), []);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
  }, []);

  // The navy night gathers into the circle, then the words appear.
  useEffect(() => {
    if (phase !== 'ask') return;
    Animated.sequence([
      Animated.delay(250),
      Animated.timing(navy, { toValue: 0, duration: still ? 0 : 1100, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      Animated.timing(askFade, { toValue: 1, duration: still ? 0 : 500, useNativeDriver: true }),
    ]).start();
  }, [phase, navy, askFade, still]);

  const merryChristmas = async () => {
    setPhase('opening');
    await unwrapChristmas();
    Animated.sequence([
      Animated.timing(askFade, { toValue: 0, duration: still ? 0 : 250, useNativeDriver: true }),
      Animated.timing(green, { toValue: 1, duration: still ? 0 : 1300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(welcomeFade, { toValue: 1, duration: still ? 0 : 700, useNativeDriver: true }),
    ]).start(() => setPhase('open'));
  };

  const scaleFrom = (v: Animated.Value) => v.interpolate({ inputRange: [0, 1], outputRange: [ORB / big, 1] });
  const circle = { position: 'absolute' as const, width: big, height: big, borderRadius: big / 2, left: w / 2 - big / 2, top: cy - big / 2 };

  if (phase !== 'open') {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.parchment }}>
        {/* The night, gathering into the circle */}
        <Animated.View style={[circle, { backgroundColor: Colors.night, transform: [{ scale: scaleFrom(navy) }] }]} />
        {/* The moon in the circle */}
        <Animated.Text
          accessibilityElementsHidden
          style={{ position: 'absolute', top: cy - 36, width: w, textAlign: 'center', fontSize: 56, lineHeight: 72, color: Colors.moonMuted, opacity: green.interpolate({ inputRange: [0, 0.15], outputRange: [1, 0], extrapolate: 'clamp' }) }}>
          ☾
        </Animated.Text>
        {/* Christmas, bursting out of it */}
        <Animated.View
          style={[
            circle,
            { backgroundColor: Xmas.pineDeep, opacity: green.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 1, 1] }), transform: [{ scale: green.interpolate({ inputRange: [0, 1], outputRange: [0.02, 1] }) }] },
          ]}
        />
        {phase === 'opening' ? <Snowfall count={30} /> : null}
        <Animated.Text
          accessibilityElementsHidden
          style={{ position: 'absolute', top: cy - 36, width: w, textAlign: 'center', fontSize: 56, lineHeight: 72, color: Xmas.gold, opacity: green, transform: [{ scale: green.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.2] }) }] }}>
          ✦
        </Animated.Text>

        <Animated.View style={[styles.ask, { top: cy + ORB / 2 + 36, opacity: askFade }]}>
          <Txt variant="caption" color={Colors.brown} style={styles.kicker}>IT&apos;S CHRISTMAS!</Txt>
          <Txt variant="title" style={{ textAlign: 'center' }}>Let&apos;s pray together through the best time of the year</Txt>
          <Txt color={Colors.inkSoft} style={{ textAlign: 'center' }}>Tap below to bring Christmas into Joanna.</Txt>
          <Pressable accessibilityRole="button" onPress={merryChristmas} disabled={phase !== 'ask'} style={({ pressed }) => [styles.merry, pressed && { opacity: 0.85 }]}>
            <Txt color={Xmas.cream} style={{ fontFamily: Fonts.sansBold, fontSize: 18 }}>Happy Christmas! 🎄</Txt>
          </Pressable>
        </Animated.View>
      </View>
    );
  }

  return <Welcome fade={welcomeFade} />;
}

function Welcome({ fade }: { fade: Animated.Value }) {
  const { profile } = useStore();
  const [reminded, setReminded] = useState(false);
  const [icon, setIcon] = useState(christmasIconOn);

  const remind = async () => {
    setReminded(await scheduleDailyReminders(profile.name, profile.morningReminderHour ?? 7));
  };

  const invite = () =>
    Share.share({
      message: `I'm praying "24 Nights to Christmas" with the Joanna app: a short bedtime prayer each night from 1 to 24 December, through the Christmas story. Pray along with me 🎄 ${SITE_URL}`,
    }).catch(() => {});

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <Snowfall count={24} />
      <Animated.View style={{ flex: 1, opacity: fade }}>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={styles.close}>
          <Txt color={Xmas.cream} style={{ fontSize: 18 }}>✕</Txt>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.inner}>
        <Image source={require('@/assets/images/wreath.png')} style={styles.wreath} accessible={false} />
        <Txt variant="caption" color={Xmas.gold} style={styles.kicker}>A CHRISTMAS PRAYER JOURNEY</Txt>
        <Txt variant="title" color={Xmas.cream} style={{ textAlign: 'center' }}>24 Nights to Christmas</Txt>
        <Txt color={Xmas.creamSoft} style={{ textAlign: 'center' }}>
          From 1 to 24 December, your bedtime prayer walks through the Christmas story, one night at a time, from the first promise of light to the shepherds on Christmas Eve. Each night has its own theme and verse, and everyone using Joanna prays it together. With Premium, each night is also written for you and the people you love, by name.
        </Txt>
        <View style={styles.freeBadge}>
          <Txt variant="caption" color={Xmas.pineDeep} style={{ fontFamily: Fonts.sansBold, letterSpacing: 0.6 }}>FREE FOR EVERYONE, ALL 24 NIGHTS</Txt>
        </View>

        <View style={styles.weeks}>
          {WEEKS.map(([name, nights, about]) => (
            <View key={name} style={styles.week}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Txt color={Xmas.gold} style={{ fontFamily: Fonts.sansBold }}>{name}</Txt>
                <Txt variant="caption" color={Xmas.creamSoft}>{nights}</Txt>
              </View>
              <Txt variant="small" color={Xmas.cream}>{about}</Txt>
            </View>
          ))}
        </View>

        <Txt variant="small" color={Xmas.creamSoft} style={{ textAlign: 'center' }}>
          Join the 24 Nights circle to pray alongside everyone else taking part.
        </Txt>

        <View style={{ gap: 10, alignSelf: 'stretch' }}>
          <Button
            title={reminded ? 'Nightly reminder is on ✓' : 'Remind me each night'}
            kind="light"
            disabled={reminded}
            onPress={remind}
          />
          {iconSwitchSupported && !icon ? (
            <Button
              title="Use the Christmas candle icon"
              kind="ghostLight"
              onPress={async () => setIcon(await setChristmasIcon(true).catch(() => false))}
            />
          ) : null}
          <Button title="Invite family and friends" kind="ghostLight" onPress={invite} />
          <Button title="See the 24 Nights circle" kind="ghostLight" onPress={() => router.replace('/circles' as never)} />
        </View>
      </ScrollView>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  freeBadge: { alignSelf: 'center', backgroundColor: Xmas.gold, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14 },
  root: { flex: 1, backgroundColor: Xmas.pineDeep },
  top: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 20, paddingTop: 8 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Xmas.pineBorder },
  inner: { paddingHorizontal: 24, paddingBottom: 48, gap: 16, alignItems: 'center' },
  wreath: { width: 150, height: 150 },
  kicker: { fontFamily: Fonts.sansBold, letterSpacing: 1 },
  ask: { position: 'absolute', left: 28, right: 28, alignItems: 'center', gap: 12 },
  merry: { marginTop: 10, backgroundColor: Xmas.red, borderRadius: 999, paddingHorizontal: 30, minHeight: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Xmas.gold },
  weeks: { alignSelf: 'stretch', gap: 8 },
  week: { backgroundColor: Xmas.pine, borderColor: Xmas.pineBorder, borderWidth: 1, borderRadius: 16, padding: 14, gap: 4 },
});
