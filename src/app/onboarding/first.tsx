import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { markSampleUsed, sampleUsed } from '@/lib/sample';
import { useStore } from '@/lib/store';

// The Joanna candle without flames, and each of its three flames on its own, all drawn to the same frame.
const CANDLE = require('@/assets/images/candle-noflame.png');
const FLAMES = [
  require('@/assets/images/first/candle-flame-1.png'),
  require('@/assets/images/first/candle-flame-2.png'),
  require('@/assets/images/first/candle-flame-3.png'),
];
const CANDLE_W = 132;
const CANDLE_H = (CANDLE_W * 342) / 444;

// "Day 0" turns to "Day 1": only the number rolls, the word "Day" stays still.
const DIGIT = 64;
const ROLL_MS = 1000;
const FLAME_MS = 500;

/**
 * End of setup: Day 0 of drawing closer to God turns to Day 1 as the candle lights, with the 1-minute sample
 * to play or skip. The sample plays once per phone: after it's tapped, only Continue is left.
 */
export default function FirstPrayer() {
  const { profile } = useStore();
  const roll = useRef(new Animated.Value(0)).current;
  const flames = useRef(FLAMES.map(() => new Animated.Value(0))).current;
  const gold = useRef(new Animated.Value(0)).current;
  // null while checking; true once this phone has played the sample (now or on an earlier visit).
  const [used, setUsed] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    sampleUsed().then((u) => !cancelled && setUsed(u));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let anim: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          roll.setValue(1);
          flames.forEach((f) => f.setValue(1));
          gold.setValue(1);
          return;
        }
        anim = Animated.sequence([
          Animated.delay(500),
          Animated.timing(roll, { toValue: 1, duration: ROLL_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
          // the three flames light one by one, left to right
          ...flames.map((f) => Animated.timing(f, { toValue: 1, duration: FLAME_MS, easing: Easing.out(Easing.quad), useNativeDriver: true })),
          Animated.timing(gold, { toValue: 1, duration: 400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        ]);
        anim.start();
      });
    return () => {
      cancelled = true;
      anim?.stop();
    };
  }, [roll, flames, gold]);

  const play = () => {
    markSampleUsed();
    setUsed(true);
    router.push({ pathname: '/player', params: { kind: 'night', first: '1' } });
  };
  // After the first prayer come the plans, then sign-in (skipped if already signed in).
  const next = () => router.push('/onboarding/paywall');

  const name = profile.name.trim();

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style="dark" />
      <View style={styles.head} accessible accessibilityLabel="Day 1 of drawing closer to God">
        <View style={styles.dayRow}>
          <Text style={styles.day}>Day </Text>
          <View style={styles.digitWindow}>
            <Animated.View style={{ transform: [{ translateY: roll.interpolate({ inputRange: [0, 1], outputRange: [0, -DIGIT * 1.25] }) }] }}>
              <Text style={styles.day}>0</Text>
              <Text style={styles.day}>1</Text>
            </Animated.View>
          </View>
        </View>
        <Txt color={Colors.brown} style={styles.sub}>of drawing closer to God</Txt>
      </View>

      <View style={styles.middle}>
        <View style={styles.card}>
          {/* the outline turns gold once all three flames are lit */}
          <Animated.View pointerEvents="none" style={[styles.goldOutline, { opacity: gold }]} />
          <View style={styles.candle} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Animated.Image source={CANDLE} style={styles.candleImg} />
            {FLAMES.map((src, i) => (
              <Animated.Image
                key={i}
                source={src}
                style={[
                  styles.candleImg,
                  StyleSheet.absoluteFill,
                  { opacity: flames[i], transform: [{ scale: flames[i].interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] },
                ]}
              />
            ))}
          </View>
          <Text style={styles.cardTitle}>{name ? `Written for ${name} tonight` : 'Written for you tonight'}</Text>
          {used === false ? <Txt variant="small" color={Colors.brown} style={{ textAlign: 'center' }}>A 1-minute sample</Txt> : null}
          {used === false ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Play your first prayer" onPress={play} style={({ pressed }) => [styles.play, pressed && { opacity: 0.85 }]}>
              <Text style={styles.playIcon}>{'\u25B6\uFE0E'}</Text>
            </Pressable>
          ) : used ? (
            <Txt variant="small" color={Colors.brown} style={{ textAlign: 'center', marginTop: 6 }}>You&apos;ve already listened to it.</Txt>
          ) : null}
        </View>
        {used === false ? <Txt color={Colors.brown} style={{ textAlign: 'center' }}>Tap play to hear it, or continue.</Txt> : null}
        {used ? <Txt color={Colors.brown} style={{ textAlign: 'center' }}>Tap Continue to go on.</Txt> : null}
      </View>

      <Button title="Continue" onPress={next} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF', paddingHorizontal: 20, paddingBottom: 16 },
  head: { alignItems: 'center', marginTop: 36, gap: 6 },
  dayRow: { flexDirection: 'row', alignItems: 'flex-start' },
  day: { fontFamily: Fonts.serifMedium, fontSize: DIGIT, lineHeight: DIGIT * 1.25, color: Colors.ink },
  digitWindow: { height: DIGIT * 1.25, overflow: 'hidden' },
  sub: { fontSize: 19, textAlign: 'center' },
  middle: { flex: 1, justifyContent: 'center', gap: 28, paddingBottom: 40 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: Colors.borderStrong,
    paddingTop: 22,
    paddingBottom: 26,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 6,
  },
  goldOutline: { position: 'absolute', top: -1.5, left: -1.5, right: -1.5, bottom: -1.5, borderRadius: 28, borderWidth: 1.5, borderColor: Colors.gold },
  candle: { width: CANDLE_W, height: CANDLE_H, marginBottom: 4 },
  candleImg: { width: CANDLE_W, height: CANDLE_H },
  cardTitle: { fontFamily: Fonts.serifMedium, fontSize: 22, lineHeight: 30, color: Colors.ink, textAlign: 'center' },
  play: { marginTop: 10, width: 56, height: 56, borderRadius: 28, backgroundColor: Colors.night, alignItems: 'center', justifyContent: 'center' },
  playIcon: { fontSize: 22, color: Colors.moon, marginLeft: 4 },
});
