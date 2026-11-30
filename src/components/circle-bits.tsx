import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Alert, Animated, Easing, Linking, StyleSheet, View } from 'react-native';

import { Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { CircleError } from '@/lib/circles';

// Plain text glyphs (with the "text, not emoji" selector) so they look the same on every phone.
const GLYPHS: Record<string, string> = {
  star: '✦', heart: '♥', book: '❡', house: '⌂', briefcase: '◆', leaf: '❦', cloud: '☁', sparkles: '✧', airplane: '✈', globe: '◎', people: '❖',
};

/** Whether the phone asks for less motion; pulses stay still then. */
function useReduceMotion() {
  const [still, setStill] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);
  return still;
}

/** A 0 → 1 loop, about every 2 seconds, while `on`. */
function usePulse(on: boolean, period = 2000) {
  const still = useReduceMotion();
  const t = useMemo(() => new Animated.Value(0), []);
  useEffect(() => {
    if (!on || still) {
      t.setValue(0);
      return;
    }
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: period, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [on, still, t, period]);
  return { t, moving: on && !still };
}

/**
 * A circle's icon. While people are praying in the circle (`live`), it breathes gently and a soft
 * halo ripples out from it, like a candle flame.
 */
export function CircleIcon({
  icon,
  size = 44,
  dark,
  live,
  color,
  haloColor,
}: {
  icon: string;
  size?: number;
  dark?: boolean;
  live?: boolean;
  /** The circle's own colour (see lib/circle-colors). */
  color?: { icon: string; text: string };
  /** The ripple's colour while people pray (red unless a screen asks for another). */
  haloColor?: string;
}) {
  const { t, moving } = usePulse(Boolean(live), 2200);
  const scale = t.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 1.07, 1] });
  const ring = t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] });
  const ringOpacity = t.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.55, 0] });
  const halo = dark ? Colors.moon : (haloColor ?? '#D93A3A');
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: size, height: size }}>
      {moving ? (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: size / 2, borderWidth: 2, borderColor: halo, opacity: ringOpacity, transform: [{ scale: ring }] }]}
        />
      ) : null}
      <Animated.View
        style={[
          styles.icon,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: dark ? Colors.nightRaised : (color?.icon ?? Colors.selectedBg) },
          live && { borderWidth: 1.5, borderColor: halo },
          moving && { transform: [{ scale }] },
        ]}>
        <Txt style={{ fontSize: size * 0.45, lineHeight: size * 0.6, fontFamily: Fonts.serif }} color={dark ? Colors.moon : (color?.text ?? Colors.night)}>
          {(GLYPHS[icon] ?? GLYPHS.people) + '︎'}
        </Txt>
      </Animated.View>
    </View>
  );
}

/** The red "praying now" dot, with a ripple that grows and fades. */
export function LivePulseDot({ size = 8, color = '#D93A3A' }: { size?: number; color?: string }) {
  const { t, moving } = usePulse(true, 1600);
  const ring = t.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] });
  const ringOpacity = t.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] });
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      {moving ? (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: color, opacity: ringOpacity, transform: [{ scale: ring }] }]}
        />
      ) : null}
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />
    </View>
  );
}

/** "12 praying tonight · 80 this week" */
export function countLine(c: { tonight: number; week: number; members: number; kind: string }) {
  const parts: string[] = [];
  if (c.kind === 'private') parts.push(`${c.members} ${c.members === 1 ? 'member' : 'members'}`);
  if (c.tonight) parts.push(`${c.tonight} prayed today`);
  else if (c.week) parts.push(`${c.week} prayed this week`);
  else if (c.kind === 'official') parts.push('Be the first today');
  return parts.join(' · ');
}

/** Show a server error. A message that sounded like a crisis gets help to call instead. */
export function showCircleError(e: unknown, fallback = 'Please try again.') {
  if (e instanceof CircleError && e.safety) {
    const buttons = e.safety.resources.slice(0, 2).map((r) => ({
      text: r.phone ? `Call ${r.phone}` : 'Find a helpline',
      onPress: () => Linking.openURL(r.phone ? `tel:${r.phone}` : (r.url ?? 'https://findahelpline.com')).catch(() => {}),
    }));
    Alert.alert('You are not alone', e.safety.message, [...buttons, { text: 'Close', style: 'cancel' }]);
    return;
  }
  Alert.alert('Something went wrong', e instanceof Error ? e.message : fallback);
}

export function timeAgo(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

const styles = StyleSheet.create({
  icon: { alignItems: 'center', justifyContent: 'center' },
});
