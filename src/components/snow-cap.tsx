import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Accelerometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Txt } from '@/components/ui';
import { Xmas } from '@/lib/christmas';

// Snow that settles on the gold line at the top of the Christmas card, and falls off when the phone is shaken.
// The pile is kept while the app is open, so it's still there when you come back to Home.

type Flake = { id: number; x: number; y: number; r: number };

const MAX_FLAKES = 110;
const HINT_KEY = 'joanna.snowcap.hinted';
let kept: Flake[] = []; // survives leaving Home and coming back
let nextId = 1;
// anything can knock the snow off: a shake, or a quick swipe of the page
const knockers = new Set<(fraction: number) => void>();
/** Knock some of the settled snow off the card: 1 = all of it. */
export function knockSnow(fraction: number) {
  knockers.forEach((k) => k(fraction));
}

const PILE_MAX = 10; // how high the snow can heap on the edge

/** Where a flake rests: on the line, or on top of the snow already beneath it. */
function restOn(pile: Flake[], x: number) {
  const near = pile.filter((o) => Math.abs(o.x - x) < 7);
  const top = near.reduce((m, o) => Math.max(m, o.y + o.r * 0.9), 0);
  return Math.min(top, PILE_MAX);
}

/** Settle what's left after some snow falls away, so no flake is left floating over a gap. */
function restack(pile: Flake[]) {
  const out: Flake[] = [];
  for (const f of [...pile].sort((a, b) => a.id - b.id)) out.push({ ...f, y: restOn(out, f.x) });
  return out;
}

/** Place this absolutely over the card: it draws the snow on the card's top edge and lets it tumble over the card. */
export function SnowCap() {
  const [w, setW] = useState(0);
  const [h, setH] = useState(0);
  const [pile, setPile] = useState<Flake[]>(() => (kept = restack(kept)));
  const [landing, setLanding] = useState<{ id: number; x: number; r: number }[]>([]);
  const [tumbling, setTumbling] = useState<Flake[]>([]);
  const [still, setStill] = useState(false);
  const [hint, setHint] = useState(false);
  const pileRef = useRef(pile);
  pileRef.current = pile;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    return () => sub.remove();
  }, []);

  // a new flake drifts down onto the line every so often
  useEffect(() => {
    if (!w || still) return;
    const t = setInterval(() => {
      if (pileRef.current.length >= MAX_FLAKES) return;
      const edge = 26; // stay off the rounded corners
      setLanding((l) => [...l, { id: nextId++, x: edge + Math.random() * (w - edge * 2), r: 2 + Math.random() * 2.5 }]);
    }, 650);
    return () => clearInterval(t);
  }, [w, still]);

  const settle = (f: { id: number; x: number; r: number }) => {
    setLanding((l) => l.filter((o) => o.id !== f.id));
    setPile((p) => {
      // sit on top of whatever snow is already there
      const next = [...p, { id: f.id, x: f.x, y: restOn(p, f.x), r: f.r }];
      kept = next;
      return next;
    });
  };

  // show "Shake" once, after enough snow has gathered
  useEffect(() => {
    if (pile.length < 40 || hint) return;
    AsyncStorage.getItem(HINT_KEY)
      .then((v) => {
        if (v) return;
        setHint(true);
        AsyncStorage.setItem(HINT_KEY, '1').catch(() => {});
        setTimeout(() => setHint(false), 4000);
      })
      .catch(() => {});
  }, [pile.length, hint]);

  // a swipe knocks off some of the snow, a hard one all of it
  useEffect(() => {
    const k = (fraction: number) => {
      const p = pileRef.current;
      if (!p.length) return;
      const falling = fraction >= 1 ? p : p.filter(() => Math.random() < fraction);
      if (!falling.length) return;
      const ids = new Set(falling.map((f) => f.id));
      setTumbling((t) => [...t, ...falling]);
      setPile((cur) => {
        const left = restack(cur.filter((f) => !ids.has(f.id)));
        kept = left;
        return left;
      });
    };
    knockers.add(k);
    return () => {
      knockers.delete(k);
    };
  }, []);

  // shake the phone: all the settled snow comes down
  useEffect(() => {
    if (still) return;
    let lastShake = 0;
    Accelerometer.setUpdateInterval(80);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      const g = Math.sqrt(x * x + y * y + z * z);
      const now = Date.now();
      if (g > 2.1 && now - lastShake > 1200 && pileRef.current.length > 0) {
        lastShake = now;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        setTumbling((t) => [...t, ...pileRef.current]);
        setPile([]);
        kept = [];
        setHint(false);
      }
    });
    return () => sub.remove();
  }, [still]);

  const onLayout = (e: LayoutChangeEvent) => {
    setW(e.nativeEvent.layout.width);
    setH(e.nativeEvent.layout.height);
  };

  if (still) return null;
  return (
    <View pointerEvents="none" style={styles.wrap} onLayout={onLayout} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {landing.map((f) => (
        <Landing key={f.id} flake={f} onDone={() => settle(f)} />
      ))}
      {pile.map((f) => (
        <View key={f.id} style={[styles.dot, { left: f.x - f.r, top: LINE - f.y - f.r * 2, width: f.r * 2, height: f.r * 2, borderRadius: f.r }]} />
      ))}
      {tumbling.map((f) => (
        <Tumble key={f.id} flake={f} fall={h} onDone={() => setTumbling((t) => t.filter((o) => o.id !== f.id))} />
      ))}
      {hint ? (
        <View style={styles.hint}>
          <Txt variant="caption" color={Xmas.cream} style={{ fontSize: 13 }}>📳 Shake to clear the snow</Txt>
        </View>
      ) : null}
    </View>
  );
}

// the gold line sits this far below the top of the overlay
const LINE = 40;

function Landing({ flake, onDone }: { flake: { x: number; r: number }; onDone: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 1500, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(({ finished }) => finished && onDone());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View
      style={[
        styles.dot,
        {
          left: flake.x - flake.r,
          top: 0,
          width: flake.r * 2,
          height: flake.r * 2,
          borderRadius: flake.r,
          opacity: t.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.9, 1] }),
          transform: [
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-30, LINE - flake.r * 2] }) },
            { translateX: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [6, -4, 0] }) },
          ],
        },
      ]}
    />
  );
}

function Tumble({ flake, fall, onDone }: { flake: Flake; fall: number; onDone: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  const drift = useRef((Math.random() - 0.5) * 120).current;
  const pop = useRef(10 + Math.random() * 30).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 900 + Math.random() * 700, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => onDone());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View
      style={[
        styles.dot,
        {
          left: flake.x - flake.r,
          top: LINE - flake.y - flake.r * 2,
          width: flake.r * 2,
          height: flake.r * 2,
          borderRadius: flake.r,
          opacity: t.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateY: t.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, -pop, fall] }) },
            { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, drift] }) },
          ],
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  // starts LINE above the card so snow can sit on its top edge, and covers the card so it can tumble down over it
  wrap: { position: 'absolute', left: 0, right: 0, top: -LINE, bottom: 0, zIndex: 5 },
  dot: { position: 'absolute', backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 1, shadowOffset: { width: 0, height: 1 } },
  hint: { position: 'absolute', alignSelf: 'center', top: 0, backgroundColor: 'rgba(26,20,17,0.82)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14 },
});
