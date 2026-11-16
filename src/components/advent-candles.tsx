import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';

import { nightKey } from '@/lib/api';

// the same candle artwork as the streak page
const LIT = require('@/assets/images/streak/streak-candle-lit.png');
const FLAME = require('@/assets/images/streak/streak-flame.png');
const HALO = require('@/assets/images/streak/streak-halo.png');

const CW = 16; // candle width
const CH = 40; // candle height

/**
 * The 24 nights of Advent as two shelves of twelve candles on the Tonight card:
 * a flickering flame for every night prayed, tonight's candle glowing gold, nights to come faint.
 */
export function AdventCandles({ night, prayedNights }: { night: number; prayedNights?: string[] }) {
  const year = nightKey().slice(0, 4);
  const prayed = new Set(prayedNights ?? []);
  const isLit = (n: number) => n <= night && prayed.has(`${year}-12-${String(n).padStart(2, '0')}`);
  const count = Array.from({ length: 24 }, (_, i) => i + 1).filter(isLit).length;

  // one clock for every flame's flicker
  const clock = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(clock, { toValue: 1, duration: 2600, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [clock]);

  return (
    <View style={styles.wrap} accessible accessibilityLabel={`${count} of 24 Advent candles lit`}>
      {[0, 1].map((r) => (
        <View key={r} style={styles.shelfWrap}>
          <View style={styles.row}>
            {Array.from({ length: 12 }, (_, i) => {
              const n = r * 12 + i + 1;
              return <AdventCandle key={n} n={n} lit={isLit(n)} tonight={n === night} future={n > night} clock={clock} />;
            })}
          </View>
          <View style={styles.shelf} />
        </View>
      ))}
    </View>
  );
}

function AdventCandle({ n, lit, tonight, future, clock }: { n: number; lit: boolean; tonight: boolean; future: boolean; clock: Animated.Value }) {
  // each flame flickers in its own rhythm
  const pts = useMemo(() => {
    const out: number[] = [];
    let v = n * 7919;
    for (let i = 0; i < 9; i++) {
      v = (v * 9301 + 49297) % 233280;
      out.push(0.86 + (v / 233280) * 0.24);
    }
    out[8] = out[0];
    return out;
  }, [n]);
  const input = pts.map((_, i) => i / 8);
  const flick = clock.interpolate({ inputRange: input, outputRange: pts });
  const sway = clock.interpolate({ inputRange: input, outputRange: pts.map((p) => (p - 0.98) * 6) });

  return (
    <View style={styles.slot}>
      {lit ? (
        <>
          <Animated.Image source={HALO} style={[styles.halo, { opacity: Animated.multiply(flick, 0.75) }]} />
          <Animated.Image
            source={FLAME}
            style={[styles.flame, { transform: [{ translateY: 14 }, { translateX: sway }, { scaleY: flick }, { translateY: -14 }] }]}
          />
        </>
      ) : null}
      {tonight && !lit ? <View style={styles.tonightGlow} /> : null}
      <Image source={LIT} style={{ width: CW, height: CH, opacity: lit ? 1 : future ? 0.22 : tonight ? 0.7 : 0.45 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4, marginBottom: 6 },
  shelfWrap: { paddingTop: 18 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 },
  slot: { width: 22, height: CH, alignItems: 'center', justifyContent: 'flex-end' },
  // the brass shelf the candles stand on
  shelf: { height: 3, borderRadius: 2, backgroundColor: '#B08A45', opacity: 0.9 },
  flame: { position: 'absolute', width: 14, height: 28, top: -18, left: 4 },
  halo: { position: 'absolute', width: 40, height: 40, top: -26, left: -9 },
  tonightGlow: {
    position: 'absolute',
    width: CW + 4,
    height: CH + 4,
    bottom: -2,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#E9C46A',
    shadowColor: '#E9C46A',
    shadowOpacity: 0.9,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 0 },
  },
});
