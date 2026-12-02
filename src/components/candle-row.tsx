import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, useWindowDimensions, View } from 'react-native';

// The Joanna candle without flames, and its three flames, all drawn to the same 444x342 frame.
const CANDLE = require('@/assets/images/candle-noflame.png');
const FLAMES = [
  require('@/assets/images/first/candle-flame-1.png'),
  require('@/assets/images/first/candle-flame-2.png'),
  require('@/assets/images/first/candle-flame-3.png'),
];
const GAP = 4;
const STEP_MS = 350;

/** A row of Joanna candles that light one by one, left to right (like the candle on the first prayer card). */
export function CandleRow({ count = 10, inset = 48 }: { count?: number; inset?: number }) {
  const { width } = useWindowDimensions();
  const w = Math.min(44, (width - inset - GAP * (count - 1)) / count);
  const h = (w * 342) / 444;
  const lit = useRef(Array.from({ length: count }, () => new Animated.Value(0))).current;

  useEffect(() => {
    let anim: Animated.CompositeAnimation | null = null;
    let done = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (done) return;
        if (reduce) {
          lit.forEach((v) => v.setValue(1));
          return;
        }
        anim = Animated.sequence([
          Animated.delay(400),
          ...lit.map((v) => Animated.timing(v, { toValue: 1, duration: STEP_MS, easing: Easing.out(Easing.quad), useNativeDriver: true })),
        ]);
        anim.start();
      });
    return () => {
      done = true;
      anim?.stop();
    };
  }, [lit]);

  return (
    <View style={[styles.row, { gap: GAP }]} accessible={false} importantForAccessibility="no-hide-descendants">
      {lit.map((v, i) => (
        <View key={i} style={{ width: w, height: h }}>
          <Image source={CANDLE} style={{ width: w, height: h }} />
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }]}>
            {FLAMES.map((f, k) => (
              <Image key={k} source={f} style={[StyleSheet.absoluteFill, { width: w, height: h }]} />
            ))}
          </Animated.View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center' },
});
