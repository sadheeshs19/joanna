import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';

import { getPreviewDay, nightKey } from '@/lib/api';

// small taper candles in brass cups, drawn for this size; flame and glow shared with the streak page
const LIT = require('@/assets/images/advent/advent-candle-lit.png');
const UNLIT = require('@/assets/images/advent/advent-candle-unlit.png');
const FLAME = require('@/assets/images/streak/streak-flame.png');
const HALO = require('@/assets/images/streak/streak-halo.png');

const CW = 12; // candle width
const CH = 32; // candle height, cup included

/**
 * The 24 nights of Advent as a row of 24 small candles in brass cups on the Tonight card:
 * a flickering flame for every night prayed, a gold mark under tonight's candle, nights to come faint.
 */
export function AdventCandles({ night, prayedNights }: { night: number; prayedNights?: string[] }) {
  const year = nightKey().slice(0, 4);
  const prayed = new Set(prayedNights ?? []);
  // testing: while previewing a date (Settings), every night before it shows lit, as if prayed; tonight lights when you pray
  const previewing = !!getPreviewDay();
  const isLit = (n: number) => n <= night && (prayed.has(`${year}-12-${String(n).padStart(2, '0')}`) || (previewing && n < night));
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
      <View style={styles.row}>
        {Array.from({ length: 24 }, (_, i) => {
          const n = i + 1;
          return <AdventCandle key={n} n={n} lit={isLit(n)} tonight={n === night} future={n > night} clock={clock} />;
        })}
      </View>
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
  const sway = clock.interpolate({ inputRange: input, outputRange: pts.map((p) => (p - 0.98) * 4) });

  return (
    <View style={styles.slot}>
      {lit ? (
        <>
          <Animated.Image source={HALO} style={[styles.halo, { opacity: Animated.multiply(flick, 0.7) }]} />
          <Animated.Image
            source={FLAME}
            style={[styles.flame, { transform: [{ translateY: 8 }, { translateX: sway }, { scaleY: flick }, { translateY: -8 }] }]}
          />
        </>
      ) : null}
      <Image source={lit ? LIT : UNLIT} style={{ width: CW, height: CH, opacity: lit ? 1 : future ? 0.3 : tonight ? 0.95 : 0.6 }} />
      {tonight && !lit ? <View style={styles.tonightMark} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 14, paddingBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  slot: { width: CW, height: CH },
  flame: { position: 'absolute', width: 8, height: 16, top: -8, left: 2 },
  halo: { position: 'absolute', width: 30, height: 30, top: -20, left: -9 },
  // a small gold bar under tonight's candle until it's lit
  tonightMark: {
    position: 'absolute',
    left: -2,
    right: -2,
    bottom: -5,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#E9C46A',
    shadowColor: '#E9C46A',
    shadowOpacity: 0.9,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
});
