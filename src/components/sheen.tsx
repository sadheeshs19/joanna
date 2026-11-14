import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

/**
 * A glossy, glass-like reflection for a card: a soft highlight over the top half, a thin bright
 * edge, and a band of light that sweeps across now and then. Put it inside a card with
 * overflow: 'hidden', as the first child so content stays on top.
 */
export function Sheen({ dark, delay = 0, sweep = true }: { dark?: boolean; delay?: number; sweep?: boolean }) {
  const [w, setW] = useState(0);
  const [still, setStill] = useState(false);
  const t = useMemo(() => new Animated.Value(0), []);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!sweep || still || !w) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(t, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(6500),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, sweep, still, w, delay]);

  const gloss = dark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.9)';
  const shade = dark ? 'rgba(0,0,0,0.12)' : 'rgba(150,110,60,0.10)';
  const band = dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.95)';
  const translateX = t.interpolate({ inputRange: [0, 1], outputRange: [-w * 0.8, w * 1.2] });

  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {/* light falling on the top of the card */}
      <LinearGradient colors={[gloss, 'rgba(255,255,255,0)', shade]} locations={[0, 0.5, 1]} start={{ x: 0.3, y: 0 }} end={{ x: 0.6, y: 1 }} style={StyleSheet.absoluteFill} />
      {/* a bright top edge, like the rim of glass */}
      <View style={[styles.edge, { backgroundColor: dark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.9)' }]} />
      {/* a band of light that passes over now and then */}
      {sweep && !still && w ? (
        <Animated.View style={[styles.band, { width: w * 0.45, transform: [{ translateX }, { rotate: '18deg' }] }]}>
          <LinearGradient colors={['rgba(255,255,255,0)', band, 'rgba(255,255,255,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  edge: { position: 'absolute', top: 0, left: 12, right: 12, height: 1 },
  band: { position: 'absolute', top: -60, bottom: -60 },
});
