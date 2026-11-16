import { StyleSheet, View } from 'react-native';

import { nightKey } from '@/lib/api';
import { Xmas } from '@/lib/christmas';

/**
 * The 24 nights of Advent as a row of small candles on the Tonight card:
 * a lit flame for every night prayed, tonight's candle ringed in gold, nights to come pale.
 */
export function AdventCandles({ night, prayedNights }: { night: number; prayedNights?: string[] }) {
  const year = nightKey().slice(0, 4);
  const prayed = new Set(prayedNights ?? []);
  return (
    <View style={styles.row} accessibilityLabel={`${[...Array(24)].filter((_, i) => prayed.has(`${year}-12-${String(i + 1).padStart(2, '0')}`)).length} of 24 nights prayed`}>
      {Array.from({ length: 24 }, (_, i) => {
        const n = i + 1;
        const lit = n <= night && prayed.has(`${year}-12-${String(n).padStart(2, '0')}`);
        const now = n === night;
        const future = n > night;
        return (
          <View key={n} style={styles.slot}>
            {lit ? <View style={styles.flame} /> : <View style={[styles.wick, future && { opacity: 0.3 }]} />}
            <View
              style={[
                styles.body,
                lit && styles.bodyLit,
                !lit && !future && styles.bodyMissed,
                future && styles.bodyFuture,
                now && !lit && styles.bodyNow,
              ]}
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 22 },
  slot: { alignItems: 'center', justifyContent: 'flex-end', width: 8 },
  // a teardrop flame with a soft glow
  flame: {
    width: 5,
    height: 5,
    marginBottom: 2,
    backgroundColor: '#F4B860',
    borderTopLeftRadius: 5,
    borderBottomLeftRadius: 5,
    borderBottomRightRadius: 5,
    transform: [{ scaleY: 1.4 }, { rotate: '45deg' }],
    shadowColor: '#F4B860',
    shadowOpacity: 1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
  },
  wick: { width: 1, height: 3, marginBottom: 1, backgroundColor: Xmas.creamSoft, opacity: 0.6 },
  body: { width: 6, height: 12, borderRadius: 1.5 },
  bodyLit: { backgroundColor: Xmas.cream },
  bodyMissed: { backgroundColor: 'rgba(246,241,228,0.35)' },
  bodyFuture: { backgroundColor: 'rgba(246,241,228,0.14)' },
  bodyNow: { backgroundColor: 'transparent', borderWidth: 1, borderColor: Xmas.gold },
});
