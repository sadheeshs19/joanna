import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Fonts } from '@/constants/theme';
import { startKidsPrayer } from '@/lib/kids';
import { useStore } from '@/lib/store';

// "Slide to pray" before a child's bedtime prayer: two open hands close together as the child
// slides, the view moves forward to a candle that lights, and then the prayer begins.

const HAND = require('@/assets/images/kids/hand.png');
const FLAME = require('@/assets/images/streak/streak-flame.png');
const HALO = require('@/assets/images/streak/streak-halo.png');

// The scene is laid out on a 1080 × 1920 canvas and scaled to the screen.
const CW = 1080;
const CH = 1920;
// The hand image: 140 × 516 units, its wrist (the pivot) at 92.9% across and 72.9% down.
const HAND_W = 140;
const HAND_H = 516;
const PIVOT_X = 130 / 140;
const PIVOT_Y = 376 / 516;

const STARS = Array.from({ length: 40 }, (_, i) => {
  const r = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
  return { x: r(1) * CW, y: r(2) * 1450, s: 2 + r(3) * 4, o: 0.25 + r(4) * 0.5 };
});

export default function KidsStart() {
  const params = useLocalSearchParams<{ child?: string; childRelation?: string }>();
  const child = params.child ?? '';
  const { width, height } = useWindowDimensions();
  const D = Math.min(width / CW, height / CH);
  const ox = (width - CW * D) / 2;
  const oy = Math.max(0, (height - CH * D) / 2);
  const at = (x: number, y: number) => ({ left: ox + x * D, top: oy + y * D });

  const p = useRef(new Animated.Value(0)).current; // the slide, 0 to 1
  const sway = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const g = useRef(new Animated.Value(0)).current; // moving forward to the candle
  const light = useRef(new Animated.Value(0)).current;
  const [done, setDone] = useState(false);
  const [screenReader, setScreenReader] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setScreenReader).catch(() => {});
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sway, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
        Animated.timing(sway, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [sway]);

  // start writing the prayer now, so it's ready when the candle is lit
  const { profile, requests } = useStore();
  useEffect(() => {
    if (child) startKidsPrayer(profile, requests, { name: child, relation: params.childRelation || 'child' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // the player fades in over the lit candle (same night sky, same candle)
  const begin = () => {
    router.replace({ pathname: '/kids-player', params: { kind: 'kids', child, childRelation: params.childRelation || 'child' } } as unknown as Parameters<typeof router.replace>[0]);
  };

  const complete = () => {
    if (done) return;
    setDone(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    Animated.sequence([
      Animated.timing(p, { toValue: 1, duration: 160, useNativeDriver: false }),
      Animated.parallel([
        Animated.timing(ring, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        Animated.timing(g, { toValue: 1, duration: 1200, delay: 300, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      ]),
      Animated.timing(light, { toValue: 1, duration: 800, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
    ]).start(() => setTimeout(begin, 500));
  };

  // the slider: the child drags the button from left to right
  const trackX0 = 222;
  const trackX1 = 858;
  const travel = (trackX1 - trackX0) * D;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !done,
        onMoveShouldSetPanResponder: () => !done,
        onPanResponderGrant: () => Haptics.selectionAsync().catch(() => {}),
        onPanResponderMove: (_, s) => p.setValue(Math.max(0, Math.min(1, s.dx / travel))),
        onPanResponderRelease: (_, s) => {
          const v = Math.max(0, Math.min(1, s.dx / travel));
          if (v > 0.85) complete();
          else Animated.spring(p, { toValue: 0, useNativeDriver: false, bounciness: 6 }).start();
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [travel, done],
  );

  // hands: from open (tilted out) to together
  const swing = Animated.add(p.interpolate({ inputRange: [0, 1], outputRange: [-42, 0] }), Animated.multiply(sway.interpolate({ inputRange: [0, 1], outputRange: [-3, 3] }), p.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })));
  const leftAngle = swing.interpolate({ inputRange: [-60, 60], outputRange: ['-60deg', '60deg'] });
  const rightAngle = swing.interpolate({ inputRange: [-60, 60], outputRange: ['60deg', '-60deg'] });
  const gap = p.interpolate({ inputRange: [0, 1], outputRange: [70 * D, 0] });
  const lift = p.interpolate({ inputRange: [0, 1], outputRange: [20 * D, 0] });
  const hw = HAND_W * D;
  const hh = HAND_H * D;

  // the scene centre and the points things scale around
  const sceneCx = ox + (CW / 2) * D;
  const sceneCy = oy + (CH / 2) * D;
  const handsScale = g.interpolate({ inputRange: [0, 1], outputRange: [1, 2.3] });
  const candleScale = g.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.15] });
  const fade = g.interpolate({ inputRange: [0, 0.25, 0.9], outputRange: [1, 0.9, 0] });
  const uiFade = (g.interpolate({ inputRange: [0, 0.3], outputRange: [1, 0], extrapolate: 'clamp' }));
  const knobX = p.interpolate({ inputRange: [0, 1], outputRange: [0, travel] });

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      {STARS.map((s, i) => (
        <View key={i} style={[styles.star, at(s.x, s.y), { width: s.s * D * 1.6, height: s.s * D * 1.6, opacity: s.o }]} />
      ))}
      <View style={[styles.moon, at(804, 254), { width: 92 * D, height: 92 * D, borderRadius: 46 * D }]}>
        <View style={{ position: 'absolute', left: 22 * D, top: -14 * D, width: 84 * D, height: 84 * D, borderRadius: 42 * D, backgroundColor: '#262c50' }} />
      </View>

      <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" style={[styles.close, { top: oy + 120 * D }]}>
        <Text style={styles.closeText}>✕</Text>
      </Pressable>

      <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: oy + 360 * D, alignItems: 'center', opacity: uiFade }}>
        <Text style={[styles.title, { fontSize: 31 }]}>{child ? `Ready to pray, ${child}?` : 'Ready to pray?'}</Text>
        <Text style={styles.sub}>Slide to bring your hands together</Text>
      </Animated.View>

      {/* the candle, behind the hands */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { transform: [{ translateY: (oy + 900 * D) - sceneCy }, { translateY: Animated.multiply(g, -40 * D) }, { scale: candleScale }, { translateY: sceneCy - (oy + 900 * D) }] }]}
      >
        <Animated.Image source={HALO} style={{ position: 'absolute', ...at(540 - 330, 760 - 330), width: 660 * D, height: 660 * D, opacity: light }} />
        <View style={[styles.wax, at(470, 840), { width: 140 * D, height: 250 * D, borderRadius: 22 * D }]}>
          <View style={{ height: 30 * D, backgroundColor: '#efe5d1', borderTopLeftRadius: 22 * D, borderTopRightRadius: 22 * D }} />
        </View>
        <View style={{ position: 'absolute', ...at(536, 812), width: 8 * D, height: 32 * D, borderRadius: 4 * D, backgroundColor: '#3a2716' }} />
        <Animated.Image
          source={FLAME}
          style={{
            position: 'absolute',
            ...at(540 - 45, 820 - 170),
            width: 90 * D,
            height: 180 * D,
            opacity: light,
            transform: [{ translateY: 90 * D }, { scaleY: light.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] }) }, { scaleX: light.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }) }, { translateY: -90 * D }],
          }}
        />
      </Animated.View>

      {/* the hands */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { opacity: fade, transform: [{ translateY: Animated.multiply(g, 520 * D) }, { translateY: oy + 1100 * D - sceneCy }, { scale: handsScale }, { translateY: sceneCy - (oy + 1100 * D) }] },
        ]}
      >
        <View style={[styles.glow, at(540 - 300, 1080 - 300), { width: 600 * D, height: 600 * D, borderRadius: 300 * D }]} />
        <Animated.View style={{ position: 'absolute', ...at(538, 1250), transform: [{ translateX: Animated.multiply(gap, -1) }, { translateY: lift }, { rotate: leftAngle }] }}>
          <Image source={HAND} style={{ position: 'absolute', left: -PIVOT_X * hw, top: -PIVOT_Y * hh, width: hw, height: hh }} />
        </Animated.View>
        <Animated.View style={{ position: 'absolute', ...at(542, 1250), transform: [{ translateX: gap }, { translateY: lift }, { rotate: rightAngle }] }}>
          <Image source={HAND} style={{ position: 'absolute', left: -(1 - PIVOT_X) * hw, top: -PIVOT_Y * hh, width: hw, height: hh, transform: [{ scaleX: -1 }] }} />
        </Animated.View>
      </Animated.View>

      {/* a soft ring when the hands meet */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          ...at(540 - 270, 1000 - 270),
          width: 540 * D,
          height: 540 * D,
          borderRadius: 270 * D,
          borderWidth: 3,
          borderColor: '#ffe3a8',
          opacity: ring.interpolate({ inputRange: [0, 0.05, 1], outputRange: [0, 0.8, 0] }),
          transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.08, 1] }) }],
        }}
      />

      {/* slide to pray */}
      <Animated.View style={{ position: 'absolute', ...at(160, 1640), width: 760 * D, height: 124 * D, opacity: uiFade }}>
        <View style={[styles.track, { borderRadius: 62 * D }]} />
        <Animated.View style={[styles.fill, { borderRadius: 62 * D, width: Animated.add(knobX, 124 * D) }]} />
        <Animated.Text style={[styles.label, { lineHeight: 124 * D, opacity: p.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>Slide to pray  ›››</Animated.Text>
        <Animated.View
          {...pan.panHandlers}
          accessible
          accessibilityRole="button"
          accessibilityLabel="Slide to pray"
          accessibilityHint="Double tap to begin the prayer"
          accessibilityActions={[{ name: 'activate' }]}
          onAccessibilityAction={() => complete()}
          style={[styles.knob, { width: 108 * D, height: 108 * D, borderRadius: 54 * D, left: 8 * D, top: 8 * D, transform: [{ translateX: knobX }] }]}
        >
          <Text style={{ fontSize: 44 * D }}>🙏</Text>
        </Animated.View>
      </Animated.View>

      {screenReader ? (
        <Pressable onPress={complete} accessibilityRole="button" style={[styles.srButton, { top: oy + 1800 * D }]}>
          <Text style={styles.srText}>Begin prayer</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#20264a' },
  star: { position: 'absolute', borderRadius: 4, backgroundColor: '#fff8e6' },
  moon: { position: 'absolute', backgroundColor: '#f4efe0', overflow: 'hidden', opacity: 0.9 },
  close: { position: 'absolute', left: 20, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: '#c9cfe6', fontSize: 22 },
  title: { fontFamily: Fonts.serifMedium, color: '#f4f1ea', textAlign: 'center', paddingHorizontal: 24 },
  sub: { fontFamily: Fonts.sans, color: '#c9cfe6', fontSize: 16, marginTop: 8 },
  wax: { position: 'absolute', backgroundColor: '#f6f1e6', overflow: 'hidden' },
  glow: { position: 'absolute', backgroundColor: 'rgba(207,216,255,0.10)' },
  track: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(233,196,106,0.25)' },
  label: { position: 'absolute', left: 0, right: 0, textAlign: 'center', color: '#f4f1ea', fontFamily: Fonts.sansBold, fontSize: 16, letterSpacing: 0.5 },
  knob: { position: 'absolute', backgroundColor: '#f4f1ea', alignItems: 'center', justifyContent: 'center' },
  srButton: { position: 'absolute', alignSelf: 'center', paddingHorizontal: 28, paddingVertical: 14, borderRadius: 24, backgroundColor: '#f4f1ea' },
  srText: { fontFamily: Fonts.sansBold, color: '#20264a', fontSize: 17 },
});
