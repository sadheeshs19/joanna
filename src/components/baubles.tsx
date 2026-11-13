import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import { Xmas } from '@/lib/christmas';

export type BaubleSpec = {
  /** Distance from the left (or right, with `fromRight`) edge, in points. */
  x: number;
  fromRight?: boolean;
  /** Length of the string above the ball. */
  string: number;
  size: number;
  color: string;
};

/** One Christmas bauble on a thin gold string. */
export function Bauble({ size, color, string }: { size: number; color: string; string: number }) {
  const cap = Math.max(5, size * 0.34);
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: 1, height: string, backgroundColor: Xmas.goldSoft, opacity: 0.8 }} />
      <View style={{ width: cap, height: Math.max(3, size * 0.18), backgroundColor: Xmas.gold, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, overflow: 'hidden', marginTop: -1 }}>
        {/* a band and a shine, so it reads as a glass ball */}
        <View style={{ position: 'absolute', left: 0, right: 0, top: size * 0.44, height: Math.max(1.5, size * 0.1), backgroundColor: Xmas.gold, opacity: 0.55 }} />
        <View style={{ position: 'absolute', left: size * 0.2, top: size * 0.16, width: size * 0.26, height: size * 0.26, borderRadius: size, backgroundColor: '#FFFFFF', opacity: 0.45 }} />
      </View>
    </View>
  );
}

/** A few baubles hanging from the top edge, swaying gently. Still when the phone asks for reduced motion. */
export function HangingBaubles({ items, top = 0, sway = true }: { items: BaubleSpec[]; top?: number; sway?: boolean }) {
  const [still, setStill] = useState(!sway);
  useEffect(() => {
    if (!sway) return;
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, [sway]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {items.map((b, i) => (
        <Swinging key={i} spec={b} top={top} still={still} index={i} />
      ))}
    </View>
  );
}

function Swinging({ spec, top, still, index }: { spec: BaubleSpec; top: number; still: boolean; index: number }) {
  const t = useMemo(() => new Animated.Value(0), []);
  useEffect(() => {
    if (still) return;
    const half = 1600 + index * 260;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: half, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: -1, duration: half * 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: half, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, still, index]);

  const deg = 3 + (index % 3);
  const rotate = t.interpolate({ inputRange: [-1, 1], outputRange: [`-${deg}deg`, `${deg}deg`] });
  const side = spec.fromRight ? { right: spec.x } : { left: spec.x };
  return (
    <Animated.View style={[{ position: 'absolute', top, transformOrigin: 'top' }, side, !still && { transform: [{ rotate }] }]}>
      <Bauble size={spec.size} color={spec.color} string={spec.string} />
    </Animated.View>
  );
}
