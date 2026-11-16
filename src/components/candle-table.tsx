import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Animated, Easing, Image, View } from 'react-native';

// Artwork drawn for Joanna: a wooden table at night, a pillar candle (lit and unlit), its flame and warm light.
const TABLE = require('@/assets/images/streak/streak-table.jpg');
const LIT = require('@/assets/images/streak/streak-candle-lit.png');
const UNLIT = require('@/assets/images/streak/streak-candle-unlit.png');
const FLAME = require('@/assets/images/streak/streak-flame.png');
const HALO = require('@/assets/images/streak/streak-halo.png');
const POOL = require('@/assets/images/streak/streak-pool.png');
const SHADOW = require('@/assets/images/streak/streak-shadow.png');

// sizes of the artwork in its own pixels
const ART_W = 1080;
const ART_H = 1000;
const CANDLE = { w: 120, h: 300, baseY: 280, topY: 66 }; // the candle sprite: its base and its wick tip
const FLAME_ART = { w: 100, h: 200, tipY: 188 };

type Spot = { x: number; y: number; s: number; tall: number; z: number; order: number; seed: number };

/** Where candles stand on the table: rows going back into the room, lit from the front middle outward. */
function layout(n: number): Spot[] {
  const rows = n <= 7 ? 1 : n <= 14 ? 2 : n <= 21 ? 3 : n <= 30 ? 4 : n <= 40 ? 5 : Math.ceil(Math.sqrt(n / 2.2));
  const perRow = Math.ceil(n / rows);
  const crowd = Math.min(1, 5.5 / perRow + 0.15);
  const spots: Omit<Spot, 'order'>[] = [];
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let r = 0; r < rows; r++) {
    const depth = rows === 1 ? 1 : r / (rows - 1); // 0 = back of the table, 1 = front
    const count = Math.floor(n / rows) + (r >= rows - (n % rows) ? 1 : 0);
    const s = crowd * (0.42 + 0.5 * depth);
    const y = rows === 1 ? 790 : 520 + depth * 360;
    const span = ART_W * (0.5 + 0.4 * depth);
    for (let i = 0; i < count; i++) {
      const x = (ART_W - span) / 2 + (span * (i + 0.5)) / count + (rnd() - 0.5) * 24 * s;
      spots.push({ x, y: y + (rnd() - 0.5) * 18 * s, s: s * (0.92 + rnd() * 0.16), tall: 0.85 + rnd() * 0.3, z: r, seed: rnd() });
    }
  }
  const order = spots
    .map((p, i) => ({ i, k: -p.z * 10000 + Math.abs(p.x - ART_W / 2) }))
    .sort((a, b) => a.k - b.k)
    .map((o) => o.i);
  return spots.map((p, i) => ({ ...p, order: order.indexOf(i) }));
}

/**
 * Candles on a wooden table, one for each night toward the next milestone.
 * Each night prayed lights one more; tonight's candle lights itself as the page opens.
 */
export function CandleTable({ size, lit, width, lightLast, children }: { size: number; lit: number; width: number; lightLast: boolean; children?: ReactNode }) {
  const spots = useMemo(() => layout(size).sort((a, b) => a.z - b.z || a.y - b.y), [size]);
  const k = width / ART_W;
  // one clock for every flame's flicker
  const clock = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(clock, { toValue: 1, duration: 2600, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [clock]);
  return (
    <View style={{ width, height: ART_H * k, overflow: 'hidden' }} accessibilityLabel={`${lit} of ${size} candles lit`}>
      <Image source={TABLE} style={{ position: 'absolute', width, height: ART_H * k }} />
      {spots.map((p) => (
        <TableCandle key={p.order} spot={p} k={k} clock={clock} lit={p.order < lit} fresh={lightLast && p.order === lit - 1} glow={size > 14 ? 0.55 : 1} />
      ))}
      {children ? <View style={{ position: 'absolute', left: 0, right: 0, top: 0 }}>{children}</View> : null}
    </View>
  );
}

function TableCandle({ spot, k, clock, lit, fresh, glow }: { spot: Spot; k: number; clock: Animated.Value; lit: boolean; fresh: boolean; glow: number }) {
  const on = useRef(new Animated.Value(lit && !fresh ? 1 : 0)).current;
  useEffect(() => {
    if (fresh) {
      on.setValue(0);
      Animated.timing(on, { toValue: 1, duration: 1100, delay: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    } else on.setValue(lit ? 1 : 0);
  }, [fresh, lit, on]);

  const s = spot.s * k;
  const cw = CANDLE.w * s;
  const ch = CANDLE.h * s * spot.tall;
  const left = spot.x * k - cw / 2;
  const top = spot.y * k - CANDLE.baseY * s * spot.tall;
  const tipX = spot.x * k;
  const tipY = top + CANDLE.topY * s * spot.tall;

  // each flame flickers on its own, from the shared clock
  const pts = useMemo(() => {
    const out: number[] = [];
    let v = spot.seed * 1000;
    for (let i = 0; i < 9; i++) {
      v = (v * 9301 + 49297) % 233280;
      out.push(0.86 + (v / 233280) * 0.24);
    }
    out[8] = out[0];
    return out;
  }, [spot.seed]);
  const input = pts.map((_, i) => i / 8);
  const flick = clock.interpolate({ inputRange: input, outputRange: pts });
  const sway = clock.interpolate({ inputRange: input, outputRange: pts.map((p) => (p - 0.98) * 18 * s) });
  const fw = FLAME_ART.w * s * 0.55;
  const fh = FLAME_ART.h * s * 0.55;

  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: spot.z }}>
      {/* warm light on the table */}
      <Animated.Image source={POOL} style={{ position: 'absolute', width: 520 * s, height: 190 * s, left: tipX - 260 * s, top: spot.y * k - 95 * s, opacity: Animated.multiply(on, glow) }} />
      <Image source={SHADOW} style={{ position: 'absolute', width: cw * 1.4, height: cw * 0.42, left: tipX - cw * 0.7, top: spot.y * k - cw * 0.21 }} />
      <Image source={UNLIT} style={{ position: 'absolute', left, top, width: cw, height: ch }} />
      <Animated.Image source={LIT} style={{ position: 'absolute', left, top, width: cw, height: ch, opacity: on }} />
      <Animated.Image
        source={HALO}
        style={{ position: 'absolute', width: 300 * s, height: 300 * s, left: tipX - 150 * s, top: tipY - 190 * s, opacity: Animated.multiply(Animated.multiply(on, flick), glow) }}
      />
      <Animated.Image
        source={FLAME}
        style={{
          position: 'absolute',
          width: fw,
          height: fh,
          left: tipX - fw / 2,
          top: tipY - (FLAME_ART.tipY / FLAME_ART.h) * fh,
          opacity: on,
          transform: [
            { translateY: fh / 2 },
            { translateX: sway },
            { scaleY: Animated.multiply(flick, on.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] })) },
            { scaleX: on.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
            { translateY: -fh / 2 },
          ],
        }}
      />
    </View>
  );
}
