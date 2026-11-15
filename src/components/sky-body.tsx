import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';

import type { Sky } from '@/lib/sky';

/**
 * The sun or moon in Home's sky: a rising sun at dawn, a bright sun by day, a large setting sun
 * in the evening, and a crescent moon with twinkling stars at night. The glow breathes slowly
 * (still when the phone asks for reduced motion).
 */
export function SkyBody({ sky }: { sky: Sky }) {
  const [still, setStill] = useState(false);
  const t = useMemo(() => new Animated.Value(0), []);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 3200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, still]);

  const breathe = t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  const glowOpacity = t.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] });
  const twinkle = (phase: number) => t.interpolate({ inputRange: [0, 0.5, 1], outputRange: phase ? [0.3, 0.9, 0.3] : [0.9, 0.3, 0.9] });

  const look = BODIES[sky.name];

  return (
    <View pointerEvents="none" style={[styles.wrap, { top: look.top, right: look.right }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* the glow: soft rings that breathe */}
      <Animated.View style={[styles.center, { opacity: glowOpacity, transform: [{ scale: breathe }] }]}>
        {look.glow.map(([size, color], i) => (
          <View key={i} style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
        ))}
      </Animated.View>

      {/* the sun, or the moon */}
      <View style={[styles.center]}>
        <View style={{ width: look.size, height: look.size, borderRadius: look.size / 2, backgroundColor: look.color, overflow: 'hidden' }}>
          {sky.name === 'night' ? (
            // a crescent: the night sky covering most of the moon
            <View style={{ position: 'absolute', width: look.size, height: look.size, borderRadius: look.size / 2, backgroundColor: sky.top[0], left: look.size * 0.32, top: -look.size * 0.12 }} />
          ) : (
            // a little warmth on the sun's face
            <View style={{ position: 'absolute', width: look.size * 0.5, height: look.size * 0.5, borderRadius: look.size, left: look.size * 0.14, top: look.size * 0.12, backgroundColor: '#FFFFFF', opacity: 0.35 }} />
          )}
        </View>
      </View>

      {sky.name === 'night'
        ? NIGHT_STARS.map(([x, y, s], i) => (
            <Animated.Text key={i} style={{ position: 'absolute', left: x, top: y, fontSize: s, color: '#FFFFFF', opacity: twinkle(i % 2) }}>
              ✦
            </Animated.Text>
          ))
        : null}
    </View>
  );
}

const BOX = 120;

// [diameter, colour] for each glow ring, largest first.
const BODIES: Record<Sky['name'], { size: number; color: string; glow: [number, string][]; top: number; right: number }> = {
  // Measured from the top of the safe area, in the band above the greeting (Home leaves room for it).
  dawn: { size: 40, color: '#FFD27A', glow: [[118, 'rgba(255,190,120,0.18)'], [84, 'rgba(255,200,130,0.28)'], [58, 'rgba(255,215,150,0.45)']], top: -34, right: 70 },
  day: { size: 36, color: '#FFF3C4', glow: [[110, 'rgba(255,255,255,0.22)'], [78, 'rgba(255,250,220,0.35)'], [54, 'rgba(255,245,200,0.55)']], top: -40, right: 76 },
  evening: { size: 48, color: '#F6A27A', glow: [[120, 'rgba(246,140,120,0.16)'], [92, 'rgba(246,160,130,0.26)'], [66, 'rgba(250,180,140,0.4)']], top: -32, right: 66 },
  night: { size: 34, color: '#F4EBD0', glow: [[92, 'rgba(244,235,208,0.08)'], [64, 'rgba(244,235,208,0.14)']], top: -38, right: 74 },
};

// Little stars around the moon: [left, top, size] inside the box.
const NIGHT_STARS = [
  [8, 30, 8],
  [96, 22, 6],
  [24, 92, 5],
  [104, 86, 7],
] as const;

const styles = StyleSheet.create({
  wrap: { position: 'absolute', width: BOX, height: BOX },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
