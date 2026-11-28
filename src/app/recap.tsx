import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { shareCardImage } from '@/components/verse-card';
import { Fonts } from '@/constants/theme';
import { namesLine } from '@/lib/reminders';
import { recapStats } from '@/lib/recap';
import { useStore } from '@/lib/store';

const NAVY: [string, string, string] = ['#2c376f', '#1a2048', '#11152f'];
const GOLD = '#ecc874';
const SOFT = '#d6b46c';
const CREAM = '#f3ecdc';
const MUTED = '#b9b09f';

const STARS = Array.from({ length: 34 }, (_, i) => [((i * 37) % 100) / 100, ((i * 53) % 47) / 100, 1 + (i % 3) * 0.6, 0.25 + (i % 4) * 0.15] as const);

/** After three nights in a row, each prayer heard to the end: what those nights held, and a card to share. */
export default function Recap() {
  const { profile, requests } = useStore();
  const s = recapStats(profile, requests);
  const [page, setPage] = useState<0 | 1>(0);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const card = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [page, fade]);
  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, []);

  const share = async () => {
    setBusy(true);
    try {
      await shareCardImage(card.current);
    } finally {
      setBusy(false);
    }
  };

  const name = profile.name?.trim();
  const rows = [
    { n: s.minutes, title: 'minutes in prayer', sub: 'Every prayer heard to the end' },
    s.family.length ? { n: s.namedTimes, title: 'times your family was named', sub: `${namesLine(s.family)}, each night` } : null,
    s.requests ? { n: s.requests, title: s.requests === 1 ? 'prayer request lifted up' : 'prayer requests lifted up', sub: s.requestExample ? `Including “${s.requestExample}”` : 'Every night, by name' } : null,
    { n: 3, title: 'verses to sleep on', sub: s.verses.join(' · ') },
  ].filter(Boolean) as { n: number; title: string; sub: string }[];
  const cardW = Math.min(width - 72, 320);

  return (
    <View style={{ flex: 1, backgroundColor: NAVY[2] }}>
      <LinearGradient colors={NAVY} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
      {STARS.map(([x, y, z, o], i) => (
        <View key={i} style={{ position: 'absolute', left: x * width, top: y * 700, width: z, height: z, borderRadius: 2, backgroundColor: '#fff', opacity: o }} />
      ))}
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={[styles.close, { top: insets.top + 10 }]}>
        <Text style={{ color: '#cfc6b4', fontSize: 16 }}>✕</Text>
      </Pressable>

      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingBottom: insets.bottom + 140, paddingHorizontal: 20 }}>
        <Animated.View style={{ opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
          {page === 0 ? (
            <View style={{ alignItems: 'center' }}>
              <View style={styles.candles}>
                {s.nights.map((n) => (
                  <View key={n.key} style={{ alignItems: 'center' }}>
                    <Candle size={1} />
                    <Text style={styles.day}>{n.label}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.kicker}>THREE NIGHTS IN A ROW</Text>
              <Text style={styles.h1}>{name ? `${name}, you prayed\nevery single night.` : 'You prayed\nevery single night.'}</Text>
              <Text style={styles.sub}>Here’s what your last three nights with Joanna looked like.</Text>
              <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 24 }}>
                {rows.map((r) => (
                  <View key={r.title} style={styles.row} accessible accessibilityLabel={`${r.n} ${r.title}. ${r.sub}`}>
                    <Text style={styles.n}>{r.n}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{r.title}</Text>
                      <Text style={styles.rowSub} numberOfLines={2}>{r.sub}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <View style={{ alignItems: 'center' }}>
              <Text style={styles.kicker}>YOUR CARD</Text>
              <Text style={[styles.h1, { fontSize: 26, lineHeight: 33, marginBottom: 26 }]}>Three nights, all with God.</Text>
              <View ref={card} collapsable={false} style={[styles.card, { width: cardW, height: cardW, borderRadius: cardW * 0.05 }]}>
                <LinearGradient colors={['#2d3870', '#1b2150', '#0e1230']} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
                <View style={[styles.frame, { top: cardW * 0.034, left: cardW * 0.034, right: cardW * 0.034, bottom: cardW * 0.034, borderRadius: cardW * 0.033 }]} />
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: cardW * 0.028, paddingTop: cardW * 0.07, paddingHorizontal: cardW * 0.1 }}>
                  <View style={{ flexDirection: 'row', gap: cardW * 0.055 }}>
                    <Candle size={cardW / 420} />
                    <Candle size={cardW / 420} />
                    <Candle size={cardW / 420} />
                  </View>
                  <Text style={{ fontFamily: Fonts.serifMediumItalic, fontSize: cardW * 0.09, lineHeight: cardW * 0.102, color: GOLD, textAlign: 'center' }}>
                    {'3 nights.\nNot one missed.'}
                  </Text>
                  <Text style={{ fontFamily: Fonts.serif, fontSize: cardW * 0.04, lineHeight: cardW * 0.062, color: '#efe7d6', textAlign: 'center' }}>
                    “They are new every morning: great is thy faithfulness.”
                  </Text>
                  <Text style={{ fontFamily: Fonts.sansBold, fontSize: cardW * 0.028, letterSpacing: cardW * 0.006, color: SOFT }}>LAMENTATIONS 3:23</Text>
                </View>
                <Image source={require('@/assets/images/brand-mark.png')} style={{ width: cardW * 0.18, height: cardW * 0.18 * 0.77, marginBottom: cardW * 0.055 }} />
              </View>
              <Text style={[styles.sub, { marginTop: 26 }]}>
                Next: <Text style={{ color: GOLD, fontFamily: Fonts.sansBold }}>7 nights</Text>. Four more candles to light.
              </Text>
            </View>
          )}
        </Animated.View>
      </ScrollView>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 18 }]}>
        {page === 0 ? (
          <Pressable accessibilityRole="button" onPress={() => setPage(1)} style={styles.gold}>
            <Text style={styles.goldText}>See my card</Text>
          </Pressable>
        ) : (
          <>
            <Pressable accessibilityRole="button" onPress={share} disabled={busy} style={[styles.gold, busy && { opacity: 0.6 }]}>
              <Text style={styles.goldText}>{busy ? 'Opening…' : 'Share my card'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#d8cfbd', fontFamily: Fonts.sansBold, fontSize: 16 }}>Done</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

/** A lit candle: flame, wick, wax. */
function Candle({ size }: { size: number }) {
  const k = size;
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ shadowColor: '#ffbe5a', shadowOpacity: 0.9, shadowRadius: 12 * k, shadowOffset: { width: 0, height: 0 } }}>
        <View style={{ width: 14 * k, height: 22 * k, borderTopLeftRadius: 7 * k, borderTopRightRadius: 7 * k, borderBottomLeftRadius: 7 * k, borderBottomRightRadius: 7 * k, backgroundColor: '#f6b450', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 3 * k, transform: [{ scaleX: 0.9 }] }}>
          <View style={{ width: 7 * k, height: 10 * k, borderRadius: 4 * k, backgroundColor: '#fff3cf' }} />
        </View>
      </View>
      <View style={{ width: 2 * k, height: 5 * k, backgroundColor: '#2A221C' }} />
      <LinearGradient colors={['#e8e1d2', '#fbf8f1', '#ddd5c4']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ width: 26 * k, height: 50 * k, borderRadius: 5 * k }} />
    </View>
  );
}

const styles = StyleSheet.create({
  close: { position: 'absolute', right: 20, zIndex: 2, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  candles: { flexDirection: 'row', gap: 26, marginBottom: 22 },
  day: { fontFamily: Fonts.sansBold, fontSize: 11, letterSpacing: 1.4, color: SOFT, marginTop: 8 },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 12, letterSpacing: 2.6, color: SOFT, textAlign: 'center' },
  h1: { fontFamily: Fonts.serifMedium, fontSize: 31, lineHeight: 38, color: '#f6efdf', textAlign: 'center', marginTop: 10, marginBottom: 10 },
  sub: { fontFamily: Fonts.sans, fontSize: 15, lineHeight: 22, color: '#cfc6b4', textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(214,180,108,0.18)', borderRadius: 16, paddingVertical: 13, paddingHorizontal: 16 },
  n: { fontFamily: Fonts.serifMedium, fontSize: 26, color: '#f1d48e', minWidth: 46, textAlign: 'center' },
  rowTitle: { fontFamily: Fonts.sansBold, fontSize: 15, color: CREAM },
  rowSub: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 18, color: MUTED },
  card: { overflow: 'hidden', alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 20, shadowOffset: { width: 0, height: 14 } },
  frame: { position: 'absolute', borderWidth: 1, borderColor: 'rgba(214,180,108,0.55)' },
  bottom: { position: 'absolute', left: 20, right: 20, bottom: 0, gap: 8 },
  gold: { minHeight: 54, borderRadius: 27, backgroundColor: '#e6c06c', alignItems: 'center', justifyContent: 'center' },
  goldText: { fontFamily: Fonts.sansBold, fontSize: 16, color: '#1b2150' },
});
