import {
  Blur,
  Canvas,
  Group,
  Image as SkiaImage,
  ImageShader,
  LinearGradient,
  makeImageFromView,
  Paint,
  Path,
  RadialGradient,
  Rect,
  Shader,
  Skia,
  useImage,
  vec,
  type SkImage,
} from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Keyboard,
  Linking,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useDerivedValue, useFrameCallback, useSharedValue, withTiming, Easing as REasing } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Fonts } from '@/constants/theme';

/**
 * "Let it go": write what you're carrying on a sheet of paper, slide it down onto the Joanna
 * candle, and watch it burn away into a verse. Nothing written here is saved or sent anywhere.
 */

const KINDS = [
  {
    id: 'forgive',
    label: 'Forgive',
    prompt: 'Who do you need to forgive?',
    placeholder: 'Lord, I forgive…',
    verse: '“As far as the east is from the west, so far hath he removed our transgressions from us.”',
    ref: 'PSALM 103:12',
  },
  {
    id: 'worry',
    label: 'Worry',
    prompt: 'What are you carrying?',
    placeholder: 'Lord, I give you my worry about…',
    verse: '“Casting all your care upon him; for he careth for you.”',
    ref: '1 PETER 5:7',
  },
  {
    id: 'regret',
    label: 'Regret',
    prompt: 'What do you want to leave with God?',
    placeholder: 'Lord, I’m sorry for…',
    verse: '“If we confess our sins, he is faithful and just to forgive us our sins.”',
    ref: '1 JOHN 1:9',
  },
] as const;

// The burn: each point of the paper burns at its own moment, from the bottom (nearest the
// flames) upwards, with an uneven edge that glows, and a scorched band just ahead of it.
const BURN_SKSL = `
uniform shader image;
uniform float progress;
uniform float2 size;
float hash(float2 p) { return fract(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
float noise(float2 p) {
  float2 i = floor(p); float2 f = fract(p); float2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + float2(1.0, 0.0)), u.x), mix(hash(i + float2(0.0, 1.0)), hash(i + float2(1.0, 1.0)), u.x), u.y);
}
half4 main(float2 xy) {
  float2 uv = xy / size;
  float n = noise(uv * float2(8.0, 10.0)) * 0.17 + noise(uv * float2(28.0, 34.0)) * 0.06;
  float b = ((1.0 - uv.y) * 0.72 + (1.0 - uv.x) * 0.18) * 0.78 + n;
  float th = progress * 1.12 - 0.04;
  half4 c = image.eval(xy);
  if (b < th) { return half4(0.0); }
  float d = b - th;
  if (progress > 0.0 && d < 0.022) {
    float e = 1.0 - d / 0.022;
    return half4(1.0, (120.0 + 110.0 * (1.0 - e)) / 255.0, (30.0 + 40.0 * (1.0 - e)) / 255.0, 1.0) * c.a;
  }
  if (progress > 0.0 && d < 0.07) {
    float k = 1.0 - (d - 0.022) / 0.048;
    return half4(mix(c.rgb, half3(0.16, 0.09, 0.05), k), c.a);
  }
  return c;
}`;
let burnEffect: ReturnType<typeof Skia.RuntimeEffect.Make> = null;
const burnShader = () => (burnEffect ??= Skia.RuntimeEffect.Make(BURN_SKSL));

// Candle image (flameless; the flames are drawn live): 444 × 342, flames centred at these x, wick at y 152.
const FLAME_X = [113.7, 220.8, 328];
const WICK_Y = 152;
const WAX_BOTTOM = 239;

const BURN_MS = 3800;
const EMBERS = 34;

export default function LetGo() {
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // a 1080 × 1920 design, fitted to the screen
  const D = Math.min(W / 1080, H / 1920);
  const ox = (W - 1080 * D) / 2;
  const oy = (H - 1920 * D) / 2;
  const at = (x: number, y: number) => ({ left: ox + x * D, top: oy + y * D });

  const [kind, setKind] = useState<(typeof KINDS)[number]>(KINDS[0]);
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<'write' | 'burning' | 'done'>('write');
  const [snapshot, setSnapshot] = useState<SkImage | null>(null);
  const [screenReader, setScreenReader] = useState(false);
  const paperRef = useRef<ComponentRef<typeof View>>(null);
  const candle = useImage(require('@/assets/images/candle-noflame.png'));

  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled().then(setScreenReader).catch(() => {});
  }, []);

  // ---- motion -------------------------------------------------------------------------------
  const slide = useRef(new Animated.Value(0)).current; // the slider knob, 0..1
  const drop = useRef(new Animated.Value(0)).current; // the paper lowering onto the flames
  const verse = useRef(new Animated.Value(0)).current; // the verse appearing
  const fadeOut = useRef(new Animated.Value(0)).current; // only if the burn can't be drawn
  const embers = useMemo(
    () =>
      Array.from({ length: EMBERS }, (_, i) => ({
        v: new Animated.Value(0),
        x: Math.random(),
        k: i / EMBERS + Math.random() * 0.03,
        drift: (Math.random() - 0.5) * 60,
        size: 4 + Math.random() * 6,
      })),
    // a new set each time something is burned
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phase === 'burning'],
  );

  const progress = useSharedValue(0); // the burn front, 0..1
  const calm = useSharedValue(0); // dims the window once the verse shows
  const clock = useSharedValue(0);
  useFrameCallback((f) => {
    clock.value = (f.timeSinceFirstFrame ?? 0) / 1000;
  });

  const paperW = 760 * D;
  const paperH = 900 * D;
  const uniforms = useDerivedValue(() => ({ progress: progress.value, size: [paperW, paperH] }));

  const burn = async () => {
    if (phase !== 'write' || !text.trim()) return;
    Keyboard.dismiss();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setPhase('burning');
    Animated.timing(drop, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    // the paper as it looks now, to burn
    const img = await makeImageFromView(paperRef as unknown as Parameters<typeof makeImageFromView>[0]).catch(() => null);
    setSnapshot(img);
    // if the paper couldn't be captured, it simply fades into the flames
    if (!img || !burnShader()) Animated.timing(fadeOut, { toValue: 1, duration: BURN_MS, useNativeDriver: true }).start();
    // the words are not kept: only the picture of the paper, until it has burned
    setText('');
    progress.value = 0;
    progress.value = withTiming(1, { duration: BURN_MS, easing: REasing.linear });
    for (let i = 1; i <= 8; i++) setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}), i * 420);
    Animated.parallel(
      embers.map((e) => Animated.timing(e.v, { toValue: 1, duration: 1300, delay: 300 + e.k * BURN_MS, useNativeDriver: true })),
    ).start();
    setTimeout(() => {
      setPhase('done');
      setSnapshot(null);
      calm.value = withTiming(1, { duration: 1200 });
      Animated.timing(verse, { toValue: 1, duration: 1200, useNativeDriver: true }).start();
      AccessibilityInfo.announceForAccessibility?.(`It's gone. ${kind.verse} ${kind.ref}`);
    }, BURN_MS + 500);
  };

  const again = () => {
    setPhase('write');
    progress.value = 0;
    calm.value = withTiming(0, { duration: 600 });
    slide.setValue(0);
    drop.setValue(0);
    fadeOut.setValue(0);
    verse.setValue(0);
  };

  // ---- slider ------------------------------------------------------------------------------
  const travel = (760 - 108 - 16) * D;
  const canBurn = phase === 'write' && text.trim().length > 0;
  const canBurnRef = useRef(canBurn);
  canBurnRef.current = canBurn;
  const burnRef = useRef(burn);
  burnRef.current = burn;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => canBurnRef.current,
        onMoveShouldSetPanResponder: () => canBurnRef.current,
        onPanResponderGrant: () => {
          Keyboard.dismiss();
          Haptics.selectionAsync().catch(() => {});
        },
        onPanResponderMove: (_, s) => slide.setValue(Math.max(0, Math.min(1, s.dx / travel))),
        onPanResponderRelease: (_, s) => {
          if (s.dx / travel > 0.85) {
            Animated.timing(slide, { toValue: 1, duration: 120, useNativeDriver: false }).start();
            burnRef.current();
          } else Animated.spring(slide, { toValue: 0, useNativeDriver: false, bounciness: 6 }).start();
        },
      }),
    [slide, travel],
  );
  const knobX = slide.interpolate({ inputRange: [0, 1], outputRange: [0, travel] });

  // ---- the scene, drawn behind everything ----------------------------------------------------
  const arch = useMemo(() => {
    const p = Skia.PathBuilder.Make();
    const l = ox + 70 * D, r = ox + 1010 * D, top = oy + 140 * D, bottom = oy + 1390 * D, rad = (r - l) / 2;
    p.moveTo(l, bottom);
    p.lineTo(l, top + rad);
    p.arcToOval(Skia.XYWHRect(l, top, r - l, rad * 2), 180, 180, false);
    p.lineTo(r, bottom);
    p.close();
    return p.build();
  }, [ox, oy, D]);
  const panes = useMemo(() => {
    const cols = ['#3d5a9e', '#8a3b55', '#c99a3e', '#3f7a6a', '#5b3f8c'];
    const out: { x: number; y: number; c: string }[] = [];
    for (let y = 0; y < 1250; y += 150) for (let x = -470; x < 470; x += 150) out.push({ x: ox + (540 + x) * D, y: oy + (140 + y) * D, c: cols[Math.abs(Math.floor(x / 150 + y / 150)) % cols.length] });
    return out;
  }, [ox, oy, D]);
  const windowOpacity = useDerivedValue(() => 0.5 * (1 - 0.5 * calm.value));

  const candleW = 560 * D;
  const candleScale = candleW / 444;
  const candleLeft = ox + 540 * D - candleW / 2;
  const candleTop = oy + 1640 * D - WAX_BOTTOM * candleScale;

  const shown = KINDS.find((k) => k.id === kind.id) ?? KINDS[0];

  return (
    <View style={{ flex: 1, backgroundColor: '#0f0d14' }}>
      <Pressable style={StyleSheet.absoluteFill} onPress={Keyboard.dismiss} accessible={false}>
        <Canvas style={StyleSheet.absoluteFill}>
          <Rect x={0} y={0} width={W} height={H} color="#0f0d14" />
          {/* a stained-glass window, far behind, softly out of focus */}
          <Group clip={arch} opacity={windowOpacity} layer={<Paint><Blur blur={18 * D * 2} /></Paint>}>
            {panes.map((p, i) => (
              <Rect key={i} x={p.x} y={p.y} width={140 * D} height={140 * D} color={p.c} />
            ))}
          </Group>
          <Rect x={0} y={oy + 950 * D} width={W} height={470 * D}>
            <LinearGradient start={vec(0, oy + 950 * D)} end={vec(0, oy + 1420 * D)} colors={['rgba(15,13,20,0)', 'rgba(15,13,20,1)']} />
          </Rect>
          <Rect x={0} y={0} width={W} height={H}>
            <RadialGradient c={vec(W / 2, oy + 700 * D)} r={900 * D} colors={['rgba(255,230,190,0.10)', 'rgba(0,0,0,0.6)']} />
          </Rect>
          {/* candlelight on the floor */}
          <Rect x={0} y={oy + 1100 * D} width={W} height={H}>
            <RadialGradient c={vec(W / 2, oy + 1560 * D)} r={560 * D} colors={['rgba(255,180,100,0.30)', 'rgba(255,170,90,0)']} />
          </Rect>
          {/* the Joanna candle and its three live flames */}
          {candle ? <SkiaImage image={candle} x={candleLeft} y={candleTop} width={candleW} height={342 * candleScale} /> : null}
          {FLAME_X.map((fx, i) => (
            <Flame key={i} x={candleLeft + fx * candleScale} y={candleTop + WICK_Y * candleScale} size={D * 0.95} clock={clock} phase={i * 1.7} />
          ))}
        </Canvas>
      </Pressable>

      {/* close */}
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={[styles.close, { top: insets.top + 10 }]}>
        <Text style={{ color: '#cfc6b4', fontSize: 16 }}>✕</Text>
      </Pressable>

      {/* heading and kind */}
      {phase === 'write' ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: Math.max(insets.top + 44, oy + 120 * D), alignItems: 'center', gap: 10 * D }}>
          <Text style={[styles.kicker, { fontSize: Math.max(11, 26 * D) }]}>LET IT GO</Text>
          <Text style={[styles.prompt, { fontSize: Math.max(20, 48 * D) }]}>{shown.prompt}</Text>
          <Text style={styles.never}>This won&apos;t be saved anywhere, not even in your journal.</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {KINDS.map((k) => (
              <Pressable
                key={k.id}
                accessibilityRole="button"
                accessibilityState={{ selected: k.id === kind.id }}
                onPress={() => setKind(k)}
                style={[styles.chip, k.id === kind.id && styles.chipOn]}>
                <Text style={[styles.chipText, k.id === kind.id && { color: '#1b2150' }]}>{k.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {/* the paper */}
      {phase !== 'done' ? (
        <Animated.View
          style={{
            position: 'absolute',
            ...at(160, 470),
            width: paperW,
            height: paperH,
            opacity: fadeOut.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
            transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [0, 56 * D] }) }, { rotate: '-1.4deg' }],
          }}>
          <View ref={paperRef} collapsable={false} style={[styles.paper, { width: paperW, height: paperH, padding: 60 * D, opacity: snapshot ? 0 : 1 }]}>
            {Array.from({ length: 8 }, (_, i) => (
              <View key={i} style={[styles.rule, { top: (210 + i * 86) * D, left: 60 * D, right: 60 * D }]} />
            ))}
            <Text style={[styles.date, { fontSize: Math.max(11, 26 * D) }]}>
              {new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}
            </Text>
            <TextInput
              value={text}
              onChangeText={setText}
              editable={phase === 'write'}
              multiline
              maxLength={400}
              placeholder={shown.placeholder}
              placeholderTextColor="rgba(58,42,28,0.35)"
              accessibilityLabel={shown.prompt}
              accessibilityHint="Nothing you write here is saved."
              style={[styles.writing, { fontSize: 56 * D, lineHeight: 86 * D, marginTop: 30 * D }]}
            />
          </View>
          {snapshot && burnShader() ? (
            <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
              <Rect x={0} y={0} width={paperW} height={paperH}>
                <Shader source={burnShader()!} uniforms={uniforms}>
                  <ImageShader image={snapshot} fit="fill" rect={{ x: 0, y: 0, width: paperW, height: paperH }} />
                </Shader>
              </Rect>
            </Canvas>
          ) : null}
          {/* sparks rising from the burning edge */}
          {phase === 'burning'
            ? embers.map((e, i) => (
                <Animated.View
                  key={i}
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: e.x * paperW,
                    top: paperH * (1 - Math.min(1, e.k * 1.05)),
                    width: e.size * D * 2,
                    height: e.size * D * 2,
                    borderRadius: e.size * D,
                    backgroundColor: '#ffb04a',
                    shadowColor: '#ff8a2a',
                    shadowOpacity: 0.9,
                    shadowRadius: 6,
                    opacity: e.v.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 1, 0] }),
                    transform: [
                      { translateY: e.v.interpolate({ inputRange: [0, 1], outputRange: [0, -260 * D] }) },
                      { translateX: e.v.interpolate({ inputRange: [0, 1], outputRange: [0, e.drift * D] }) },
                    ],
                  }}
                />
              ))
            : null}
        </Animated.View>
      ) : null}

      {/* the verse, where the paper was */}
      {phase === 'done' ? (
        <Animated.View style={{ position: 'absolute', left: 60 * D + ox, right: 60 * D + ox, top: oy + 560 * D, alignItems: 'center', gap: 22 * D, opacity: verse }}>
          <Text style={{ color: '#d6b46c', fontSize: 34 * D }}>✦</Text>
          <Text style={[styles.verse, { fontSize: Math.max(20, 58 * D), lineHeight: Math.max(28, 84 * D) }]}>{shown.verse}</Text>
          <Text style={[styles.kicker, { fontSize: Math.max(11, 28 * D) }]}>{shown.ref}</Text>
          <Text style={[styles.gone, { fontSize: Math.max(13, 30 * D) }]}>It’s gone. What you burn here isn’t saved anywhere.</Text>
        </Animated.View>
      ) : null}

      {/* slide to let it go */}
      {phase === 'write' ? (
        <View style={{ position: 'absolute', ...at(160, 1765), width: 760 * D, height: 108 * D, opacity: canBurn ? 1 : 0.55 }}>
          <View style={[styles.track, { borderRadius: 54 * D }]} />
          <Animated.View style={[styles.fill, { borderRadius: 54 * D, width: Animated.add(knobX, 108 * D) }]} />
          <Animated.Text style={[styles.label, { lineHeight: 108 * D, fontSize: Math.max(14, 34 * D), opacity: slide.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' }) }]}>
            {text.trim() ? 'Slide to let it go  ›››' : 'Write it on the paper first'}
          </Animated.Text>
          <Animated.View
            {...pan.panHandlers}
            accessible
            accessibilityRole="button"
            accessibilityLabel="Slide to let it go"
            accessibilityHint="Double tap to burn the paper"
            accessibilityState={{ disabled: !canBurn }}
            accessibilityActions={[{ name: 'activate' }]}
            onAccessibilityAction={() => burn()}
            style={[styles.knob, { width: 92 * D, height: 92 * D, borderRadius: 46 * D, left: 8 * D, top: 8 * D, transform: [{ translateX: knobX }] }]}>
            <Text style={{ fontSize: 34 * D, color: '#1b2150' }}>🔥</Text>
          </Animated.View>
        </View>
      ) : null}

      {screenReader && phase === 'write' ? (
        <Pressable onPress={burn} accessibilityRole="button" style={[styles.srButton, { top: oy + 1640 * D }]}>
          <Text style={styles.srText}>Let it go</Text>
        </Pressable>
      ) : null}

      {phase === 'done' ? (
        <Animated.View style={{ position: 'absolute', left: 24, right: 24, bottom: insets.bottom + 24, gap: 10, opacity: verse }}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.gold}>
            <Text style={styles.goldText}>Amen</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={again} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#d8cfbd', fontFamily: Fonts.sansBold, fontSize: 15 }}>Let go of something else</Text>
          </Pressable>
        </Animated.View>
      ) : null}

      {/* someone to talk to, always within reach */}
      {phase === 'write' ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => Linking.openURL('https://findahelpline.com').catch(() => {})}
          style={{ position: 'absolute', alignSelf: 'center', bottom: Math.max(insets.bottom, 8), minHeight: 32, justifyContent: 'center' }}>
          <Text style={{ color: '#8f8778', fontSize: 12, fontFamily: Fonts.sans }}>Carrying something heavy? Find someone to talk to ›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** One live flame: a soft teardrop that flickers, drawn on the scene canvas. */
function Flame({ x, y, size, clock, phase }: { x: number; y: number; size: number; clock: { value: number }; phase: number }) {
  const path = useMemo(() => {
    const p = Skia.PathBuilder.Make();
    p.moveTo(0, -104);
    p.cubicTo(30, -56, 30, -6, 0, 0);
    p.cubicTo(-30, -6, -30, -56, 0, -104);
    p.close();
    return p.build();
  }, []);
  const transform = useDerivedValue(() => {
    const t = clock.value + phase;
    const f = 1 + 0.06 * Math.sin(t * 13) + 0.03 * Math.sin(t * 7.3);
    return [{ translateX: x + 2 * Math.sin(t * 5) }, { translateY: y }, { scaleX: size }, { scaleY: size * f }];
  });
  return (
    <Group transform={transform}>
      <Path path={path}>
        <RadialGradient c={vec(0, -30)} r={66} colors={['#fffbe6', '#ffd27a', '#f39a32', 'rgba(240,120,30,0)']} positions={[0, 0.35, 0.75, 1]} />
      </Path>
    </Group>
  );
}

const styles = StyleSheet.create({
  close: { position: 'absolute', right: 20, zIndex: 3, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  kicker: { fontFamily: Fonts.sansBold, letterSpacing: 2.4, color: '#d6b46c', textAlign: 'center' },
  prompt: { fontFamily: Fonts.serifMedium, color: '#f3ecdc', textAlign: 'center', paddingHorizontal: 20 },
  never: { fontFamily: Fonts.sans, fontSize: 12, color: '#b9b09f', textAlign: 'center', paddingHorizontal: 24 },
  chip: { borderRadius: 16, borderWidth: 1, borderColor: 'rgba(214,180,108,0.5)', paddingHorizontal: 14, minHeight: 32, justifyContent: 'center' },
  chipOn: { backgroundColor: '#e6c06c', borderColor: '#e6c06c' },
  chipText: { fontFamily: Fonts.sansBold, fontSize: 13, color: '#e7dfcd' },
  paper: { backgroundColor: '#efe0c0', borderRadius: 4, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 20, shadowOffset: { width: 0, height: 12 } },
  rule: { position: 'absolute', height: 1, backgroundColor: 'rgba(140,110,80,0.22)' },
  date: { fontFamily: Fonts.sans, color: 'rgba(90,70,50,0.6)' },
  writing: { fontFamily: 'DancingScript_500Medium', color: '#3a2a1c', textAlignVertical: 'top', padding: 0, flex: 1 },
  verse: { fontFamily: Fonts.serifItalic, color: '#f1d48e', textAlign: 'center' },
  gone: { fontFamily: Fonts.sans, color: '#e2d9c6', textAlign: 'center', marginTop: 14 },
  track: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(214,180,108,0.45)' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(230,192,108,0.22)' },
  label: { position: 'absolute', left: 0, right: 0, textAlign: 'center', color: '#e7dfcd', fontFamily: Fonts.sans },
  knob: { position: 'absolute', backgroundColor: '#e6c06c', alignItems: 'center', justifyContent: 'center' },
  srButton: { position: 'absolute', alignSelf: 'center', backgroundColor: '#e6c06c', borderRadius: 26, paddingHorizontal: 28, minHeight: 52, justifyContent: 'center' },
  srText: { fontFamily: Fonts.sansBold, fontSize: 16, color: '#1b2150' },
  gold: { minHeight: 54, borderRadius: 27, backgroundColor: '#e6c06c', alignItems: 'center', justifyContent: 'center' },
  goldText: { fontFamily: Fonts.sansBold, fontSize: 16, color: '#1b2150' },
});
