import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';

/**
 * A field of candles on the ground, one for each night toward the next milestone.
 * Each night prayed lights one more, from the front of the field outward.
 * The candle lit tonight lights itself as the sheet opens.
 */
export function CandleField({ size, lit, width, lightLast }: { size: number; lit: number; width: number; lightLast: boolean }) {
  const spots = useMemo(() => layout(size, width), [size, width]);
  const height = spots.length ? Math.max(...spots.map((s) => s.y + s.h)) + 16 : 0;
  return (
    <View style={{ width, height }} accessibilityLabel={`${lit} of ${size} candles lit`}>
      {/* the ground the candles stand on */}
      <LinearGradient colors={['rgba(35,41,66,0)', Colors.nightDeep, Colors.nightDeep]} style={[StyleSheet.absoluteFill, { top: 18, borderRadius: 28 }]} />
      {spots.map((s) => (
        <FieldCandle key={s.order} spot={s} lit={s.order < lit} fresh={lightLast && s.order === lit - 1} next={s.order === lit} />
      ))}
    </View>
  );
}

type Spot = { x: number; y: number; scale: number; h: number; order: number; z: number };

function layout(n: number, width: number): Spot[] {
  if (!n || !width) return [];
  const rows = n <= 7 ? 1 : n <= 14 ? 2 : n <= 21 ? 3 : n <= 30 ? 4 : n <= 40 ? 5 : Math.ceil(Math.sqrt(n / 2));
  const perRow = Math.ceil(n / rows);
  const base = Math.min(1, 7 / perRow + 0.25); // smaller candles when the field is crowded
  const spots: Omit<Spot, 'order'>[] = [];
  for (let r = 0; r < rows; r++) {
    const depth = rows === 1 ? 1 : r / (rows - 1); // 0 = back, 1 = front
    const scale = base * (0.55 + 0.45 * depth);
    // spread evenly, the extra candles going to the front rows
    const count = Math.floor(n / rows) + (r >= rows - (n % rows) ? 1 : 0);
    const w = 18 * scale;
    const h = 52 * scale;
    const span = width * (0.62 + 0.34 * depth);
    const gap = count > 1 ? (span - w) / (count - 1) : 0;
    const x0 = (width - span) / 2 + (r % 2 ? gap / 4 : 0);
    const y = 8 + r * 46 * base * (0.6 + 0.4 * depth);
    for (let i = 0; i < count; i++) spots.push({ x: count > 1 ? x0 + i * gap : width / 2 - w / 2, y, scale, h, z: r });
  }
  // light from the front centre outward, like a flame passed from candle to candle
  const centre = width / 2;
  const order = spots
    .map((s, i) => ({ i, k: -s.z * 1000 + Math.abs(s.x - centre) }))
    .sort((a, b) => a.k - b.k)
    .map((o) => o.i);
  return spots.map((s, i) => ({ ...s, order: order.indexOf(i) }));
}

function FieldCandle({ spot, lit, fresh, next }: { spot: Spot; lit: boolean; fresh: boolean; next: boolean }) {
  const flame = useRef(new Animated.Value(lit && !fresh ? 1 : 0)).current;
  useEffect(() => {
    if (fresh) {
      Animated.timing(flame, { toValue: 1, duration: 900, delay: 500, useNativeDriver: true }).start();
    } else flame.setValue(lit ? 1 : 0);
  }, [fresh, lit, flame]);
  const s = spot.scale;
  return (
    <View style={{ position: 'absolute', left: spot.x, top: spot.y, width: 18 * s, height: spot.h, alignItems: 'center', justifyContent: 'flex-end', zIndex: spot.z }}>
      <Animated.View
        style={{
          opacity: flame,
          transform: [{ scale: flame.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }, { scaleY: 1.5 }],
          marginBottom: 6 * s,
          shadowColor: '#F4B860',
          shadowOpacity: 0.95,
          shadowRadius: 9 * s,
          shadowOffset: { width: 0, height: 0 },
        }}>
        <View style={{ width: 9 * s, height: 9 * s, backgroundColor: '#F4B860', borderTopLeftRadius: 9 * s, borderBottomLeftRadius: 9 * s, borderBottomRightRadius: 9 * s, transform: [{ rotate: '45deg' }] }} />
      </Animated.View>
      <View style={{ width: 2 * s, height: 4 * s, backgroundColor: lit || fresh ? '#3B2A1A' : Colors.moonSoft, opacity: lit || fresh ? 1 : 0.5 }} />
      <View
        style={[
          { width: 18 * s, height: 30 * s, borderRadius: 4 * s, backgroundColor: '#F4F1EA', opacity: lit || fresh ? 1 : 0.28 },
          next && !lit && { opacity: 1, backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.moonSoft },
        ]}
      />
    </View>
  );
}
