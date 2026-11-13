import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';

type Flake = { x: number; size: number; duration: number; delay: number; drift: number; opacity: number; crystal: boolean; spin: number };

/** Gentle falling snow behind festive content. Still when the phone asks for reduced motion. */
export function Snowfall({ count = 18, color = '#FFFFFF' }: { count?: number; color?: string }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [still, setStill] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);

  const flakes = useMemo<Flake[]>(
    () =>
      Array.from({ length: count }, (_, i) => {
        const r = (n: number) => ((Math.sin((i + 1) * 9301 + n * 49297) + 1) / 2) % 1; // steady pseudo-random
        return {
          x: r(1),
          size: 2 + r(2) * 3.5,
          duration: 7000 + r(3) * 7000,
          delay: r(4) * 7000,
          drift: (r(5) - 0.5) * 40,
          opacity: 0.35 + r(6) * 0.5,
          // About one in three is a six-pointed snowflake that turns as it falls; the rest are soft dots.
          crystal: i % 3 === 0,
          spin: r(7) > 0.5 ? 1 : -1,
        };
      }),
    [count],
  );

  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={onLayout} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {size.h > 0 ? flakes.map((f, i) => <FlakeView key={i} flake={f} w={size.w} h={size.h} still={still} color={color} />) : null}
    </View>
  );
}

function FlakeView({ flake, w, h, still, color }: { flake: Flake; w: number; h: number; still: boolean; color: string }) {
  const t = useMemo(() => new Animated.Value(still ? flake.delay / 14000 : 0), [still, flake.delay]);
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(flake.delay),
        Animated.timing(t, { toValue: 1, duration: flake.duration, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, still, flake]);

  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [-10, h + 10] });
  const translateX = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, flake.drift, 0] });
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${flake.spin * 240}deg`] });

  if (flake.crystal) {
    const fs = 9 + flake.size * 2.4;
    return (
      <Animated.View
        style={{
          position: 'absolute',
          left: flake.x * w,
          top: still ? (flake.delay / 7000) * h * 0.9 : 0,
          opacity: Math.min(0.85, flake.opacity + 0.15),
          transform: still ? [] : [{ translateY }, { translateX }, { rotate }],
        }}>
        <Text style={{ fontSize: fs, lineHeight: fs * 1.15, color }}>{'\u2744\uFE0E'}</Text>
      </Animated.View>
    );
  }
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: flake.x * w,
        top: still ? (flake.delay / 7000) * h * 0.9 : 0,
        width: flake.size,
        height: flake.size,
        borderRadius: flake.size / 2,
        backgroundColor: color,
        opacity: flake.opacity,
        transform: still ? [] : [{ translateY }, { translateX }],
      }}
    />
  );
}
