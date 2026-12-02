import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Snowfall } from '@/components/snowfall';
import { Button, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { generatePrayer, nightKey, tonightCircleIds } from '@/lib/api';
import { takeKidsPrayer, withChildFinished } from '@/lib/kids';
import * as Haptics from 'expo-haptics';
import { markPrayed } from '@/lib/circles';
import { dayKey, freeSeasonTonight } from '@/lib/access';
import { getSaved, localAudio, savePrayer, tonightsSaved, type SavedPrayer } from '@/lib/history';
import { adventTonight } from '@/lib/advent';
import { isChristmasDay, christmasThemeOn, Xmas } from '@/lib/christmas';
import { formatTime, SLEEP_TIMERS, SOUNDSCAPES } from '@/lib/audio';
import { usePurchases } from '@/lib/purchases';
import { useAuth } from '@/lib/auth';
import { useStore } from '@/lib/store';
import { withTonight } from '@/lib/streak';
import { withHeard } from '@/lib/recap';
import { reportFamilyPrayed } from '@/lib/family';
import type { GeneratedPrayer, PrayerKind } from '@/lib/types';

const TITLES: Record<PrayerKind, string> = {
  night: "Tonight's prayer",
  morning: 'Morning blessing',
  now: 'A prayer for now',
  sleep: 'Sleep prayer',
  kids: "Kids' bedtime prayer",
};

export default function Player() {
  const params = useLocalSearchParams<{ kind?: PrayerKind; situation?: string; first?: string; child?: string; childRelation?: string; saved?: string }>();
  const kind: PrayerKind = (['morning', 'now', 'sleep', 'kids'] as string[]).includes(params.kind ?? '') ? (params.kind as PrayerKind) : 'night';
  // A bedtime-style prayer: counts toward the streak.
  const bedtime = kind === 'night' || kind === 'sleep' || kind === 'kids';
  // Replaying a saved prayer from the history.
  const savedId = params.saved;
  // The first prayer, played free at the end of onboarding; the plans come after it.
  const isFirst = params.first === '1';
  const { profile, requests, updateProfile } = useStore();
  const { isPremium } = usePurchases();
  const { session } = useAuth();
  // From 1 to 25 December the bedtime prayer is pine green and gold, with gentle snow.
  const festive = kind === 'night' && christmasThemeOn();

  const [prayer, setPrayer] = useState<GeneratedPrayer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showHelpFirst, setShowHelpFirst] = useState(false);
  // Every prayer opens in Silence; the listener can tap to choose Rain, Ocean or 432 Hz.
  const [soundIndex, setSoundIndex] = useState(0);
  // The long sleep prayer keeps the soundscape going for an hour; a bedtime prayer for 30 minutes.
  // (The 1-minute first prayer has no sleep timer: it unlocks after sign-up.)
  const [timerIndex, setTimerIndex] = useState(isFirst ? 0 : kind === 'sleep' ? 3 : kind === 'night' ? 2 : 0);
  const [title, setTitle] = useState<string | null>(null);
  const stopAt = useRef<number | null>(null);

  const voice = useAudioPlayer(null, { updateInterval: 500 });
  const ambience = useAudioPlayer(null);
  const status = useAudioPlayerStatus(voice);

  // Write and voice the prayer.
  useEffect(() => {
    let cancelled = false;
    const child = params.child ? { name: params.child, relation: params.childRelation ?? 'child' } : undefined;
    // A saved prayer, or tonight's prayer already on the phone, plays from the phone: nothing is made again.
    const fromPhone = (x: SavedPrayer): GeneratedPrayer => ({ kind: x.kind, script: x.script, audioUrl: localAudio(x) ?? x.audioUrl });
    const load: Promise<GeneratedPrayer> = savedId
      ? getSaved(savedId).then((x) => {
          if (!x) throw new Error('not found');
          setTitle(x.title);
          return fromPhone(x);
        })
      : (kind === 'night' || kind === 'morning' || kind === 'sleep') && !isFirst
        ? tonightsSaved(kind, nightKey()).then((x) => (x ? fromPhone(x) : generatePrayer(kind, profile, requests, params.situation, child, { first: isFirst })))
        : (kind === 'kids' && child && takeKidsPrayer(child)) || generatePrayer(kind, profile, requests, params.situation, child, { first: isFirst });
    load
      .then((p) => {
        if (cancelled) return;
        setPrayer(p);
        if (p.safety?.crisis) setShowHelpFirst(true);
        if (p.audioUrl) {
          voice.replace({ uri: p.audioUrl });
          voice.setActiveForLockScreen(true, { title: TITLES[p.kind] ?? TITLES[kind], artist: 'Joanna' }, { showSeekBackward: true, showSeekForward: true });
        }
      })
      .catch(() => !cancelled && setError('We could not reach Joanna. Check your connection and try again.'));
    return () => {
      cancelled = true;
    };
    // Generate once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start playing once loaded (only once), unless help is shown first.
  const started = useRef(false);
  useEffect(() => {
    if (status.isLoaded && !showHelpFirst && !started.current) {
      started.current = true;
      voice.play();
    }
  }, [status.isLoaded, showHelpFirst, voice]);

  // Once a prayer starts: a bedtime prayer counts toward the streak and, outside the free
  // season, uses up the one free first prayer; a "Pray now" uses up the free one of the day.
  const counted = useRef(false);
  useEffect(() => {
    if (!status.playing || counted.current) return;
    counted.current = true;
    // Keep it in the history so it can be heard again ("Pray now" stays private).
    // The 1-minute sample from setup isn't kept: it would stand in for tonight's full prayer.
    if (prayer && kind !== 'now' && !savedId && !isFirst && !prayer.audioUrl?.startsWith('file:')) {
      const heading =
        kind === 'kids' && params.child
          ? `Bedtime prayer for ${params.child}`
          : kind === 'night' && adventTonight()
            ? `24 Nights to Christmas · Night ${adventTonight()?.night}`
            : TITLES[kind];
      savePrayer({ kind, title: heading, script: prayer.script, audioUrl: prayer.audioUrl, night: nightKey() }).catch(() => {});
    }
    if (savedId) return;
    if (bedtime && kind !== 'night') {
      updateProfile({ prayedNights: withTonight(profile.prayedNights) });
    } else if (kind === 'night') {
      const circleIds = tonightCircleIds();
      if (circleIds.length) markPrayed(circleIds).catch(() => {});
      updateProfile({
        prayedNights: withTonight(profile.prayedNights),
        ...(!isPremium && !profile.freeNightUsed && !freeSeasonTonight() ? { freeNightUsed: nightKey() } : {}),
      });
    } else if (kind === 'now') {
      // every prayer keeps the candle lit, a quick "Pray now" too
      updateProfile({ prayedNights: withTonight(profile.prayedNights), ...(!isPremium ? { freeNowUsed: dayKey() } : {}) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, status.playing, isPremium, profile.prayedNights, profile.freeNightUsed, updateProfile]);

  // Background soundscape: load when the choice changes…
  useEffect(() => {
    const s = SOUNDSCAPES[soundIndex];
    ambience.pause();
    if (!s.url) return;
    ambience.replace({ uri: s.url });
    ambience.loop = true;
    ambience.volume = 0.2; // kept low so the prayer voice stays clear (was 0.35)
  }, [soundIndex, ambience]);

  // …start with the prayer, and keep playing after it ends until the sleep timer
  // or the listener pauses.
  useEffect(() => {
    if (SOUNDSCAPES[soundIndex].url && status.playing) ambience.play();
  }, [status.playing, soundIndex, ambience]);

  const togglePlay = () => {
    if (status.playing) {
      voice.pause();
      ambience.pause();
    } else {
      voice.play();
    }
  };

  // Sleep timer: everything stops after the chosen minutes.
  useEffect(() => {
    const minutes = SLEEP_TIMERS[timerIndex];
    stopAt.current = minutes ? Date.now() + minutes * 60_000 : null;
  }, [timerIndex]);

  useEffect(() => {
    const id = setInterval(() => {
      if (stopAt.current && Date.now() >= stopAt.current) {
        voice.pause();
        ambience.pause();
        stopAt.current = null;
      }
    }, 5000);
    return () => clearInterval(id);
  }, [voice, ambience]);

  useEffect(() => {
    return () => {
      voice.setActiveForLockScreen(false);
    };
  }, [voice]);

  const close = () => {
    voice.pause();
    ambience.pause();
    router.back();
  };

  // After the first prayer (Continue, or when it ends): sign in, then the plans.
  const afterFirst = () => {
    voice.pause();
    ambience.pause();
    router.replace(session ? '/onboarding/paywall' : ('/onboarding/account' as never));
  };

  // After a free prayer ends (an Advent night, the free first prayer, or the day's free "Pray now"),
  // a quiet invitation to Premium appears below the player. Never during the prayer.
  const [finished, setFinished] = useState(false);
  useEffect(() => {
    if (!status.didJustFinish) return;
    setFinished(true);
    // a child who heard their prayer to the end: their parents see it in the Family tab
    if (kind === 'kids' && params.child && !savedId) updateProfile(withChildFinished(profile, params.child));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.didJustFinish]);
  // A bedtime prayer heard to the end (or nearly): kept for the three-night recap, with how long it was.
  const heard = useRef(false);
  const nearEnd = !!status.duration && status.currentTime / status.duration >= 0.9;
  useEffect(() => {
    if (heard.current || savedId || !(nearEnd || status.didJustFinish)) return;
    if (kind !== 'night' && kind !== 'sleep' && kind !== 'now') return;
    heard.current = true;
    updateProfile({ heardNights: withHeard(profile.heardNights, Math.round(status.duration || 0)) });
    // Joanna Family: the others hear "… prayed for you tonight"
    if (kind !== 'now') reportFamilyPrayed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nearEnd, status.didJustFinish]);
  const invite = finished && !isPremium && !isFirst && !savedId && (kind === 'night' || kind === 'now');
  const inviteText =
    kind === 'now'
      ? 'That was today\u2019s free prayer. With Joanna Premium you can pray for any moment, as often as you need.'
      : adventTonight() || isChristmasDay()
        ? 'Tonight\u2019s prayer was shared by everyone praying with Joanna. Would you like Joanna to pray for your own family, by name, every night?'
        : 'Would you like a prayer like this every night, written for your family by name?';

  // A child's prayer: the lit candle from "slide to pray" stays, and when the prayer ends the child says Amen.
  const kids = kind === 'kids';
  const sayAmen = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    voice.pause();
    ambience.pause();
    router.back();
  };

  // When the first (free) prayer ends, move on to sign-in and the plans.
  useEffect(() => {
    if (isFirst && status.didJustFinish) afterFirst();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFirst, status.didJustFinish]);

  const lines = useMemo(() => subtitleChunks(prayer?.script ?? ''), [prayer]);
  const progress = status.duration ? status.currentTime / status.duration : 0;
  // Show the words roughly matching where the voice is (longer chunks stay up longer).
  const currentLine = useMemo(() => {
    if (!lines.length) return '';
    const total = lines.reduce((n, l) => n + l.length, 0);
    let at = progress * total;
    for (const l of lines) {
      if (at < l.length) return l;
      at -= l.length;
    }
    return lines[lines.length - 1];
  }, [lines, progress]);

  if (showHelpFirst && prayer?.safety) {
    return (
      <SafeAreaView style={styles.root}>
        <StatusBar style="light" />
        <ScrollView contentContainerStyle={{ gap: 18, padding: 24 }}>
          <Text style={styles.helpTitle}>You don&apos;t have to carry this alone.</Text>
          <Txt color={Colors.moonMuted}>{prayer.safety.message}</Txt>
          {prayer.safety.resources.map((r) => (
            <Pressable
              key={r.label}
              accessibilityRole="button"
              onPress={() => Linking.openURL(r.phone ? `tel:${r.phone}` : (r.url ?? ''))}
              style={styles.resource}>
              <Txt style={{ fontFamily: Fonts.sansBold }} color={Colors.moon}>{r.label}</Txt>
              <Txt variant="small" color={Colors.moonSoft}>{r.phone ? `Call or text ${r.phone}` : r.url}</Txt>
            </Pressable>
          ))}
          <Button title="Continue to my prayer" kind="light" onPress={() => setShowHelpFirst(false)} />
          <Button title="Close" kind="ghostLight" onPress={close} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, festive && { backgroundColor: Xmas.pineDeep }, kids && { backgroundColor: KIDS_SKY }]}>
      <StatusBar style="light" />
      {festive ? <Snowfall count={28} /> : null}
      <View style={styles.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close player" onPress={close} style={styles.iconButton}>
          <Text style={{ color: Colors.moonSoft, fontSize: 22 }}>⌄</Text>
        </Pressable>
        <Txt variant="small" color={festive ? Xmas.goldSoft : Colors.moonSoft}>{title ?? (isFirst ? 'Your first prayer' : kind !== 'night' ? (kind === 'kids' && params.child ? `Bedtime prayer for ${params.child}` : TITLES[kind]) : adventTonight() ? `24 Nights to Christmas · Night ${adventTonight()?.night}` : isChristmasDay() ? 'Christmas night' : TITLES[kind])}</Txt>
        <View style={styles.iconButton} />
      </View>

      <View style={styles.center}>
        {kids ? <KidsCandle /> : null}
        {kids ? null : <View style={[styles.orbOuter, festive && styles.orbWreath]}>
          {/* In December the moon becomes a gold star inside a Christmas wreath. */}
          {festive ? <Image source={require('@/assets/images/wreath.png')} style={styles.wreath} accessibilityIgnoresInvertColors /> : null}
          <View style={[styles.orbInner, festive && { backgroundColor: Xmas.pineRaised }, status.playing && { backgroundColor: festive ? '#36604A' : '#454E75' }]}>
            <Text style={{ fontSize: 52, color: festive ? Xmas.gold : Colors.moonMuted }}>{festive ? '✦' : '☾'}</Text>
          </View>
        </View>}

        {error ? (
          <View style={{ gap: 14, alignItems: 'center' }}>
            <Txt color={Colors.moonMuted} style={{ textAlign: 'center' }}>{error}</Txt>
            <Button title="Close" kind="light" onPress={close} />
          </View>
        ) : !prayer ? (
          <View style={{ gap: 12, alignItems: 'center' }}>
            <ActivityIndicator color={Colors.moon} />
            <Txt color={Colors.moonMuted}>{savedId ? 'Opening your prayer…' : kind === 'kids' && params.child ? `Writing a prayer for ${params.child}…` : `Writing your prayer, ${profile.name}…`}</Txt>
            {kind === 'sleep' && !savedId ? <Txt variant="small" color={Colors.moonSoft} style={{ textAlign: 'center' }}>A long prayer takes a minute to prepare.</Txt> : null}
            {isFirst ? <Txt variant="small" color={Colors.moonSoft} style={{ textAlign: 'center' }}>Your first prayer is our gift. It takes a moment to write.</Txt> : null}
          </View>
        ) : (
          <View style={styles.lineBox}>
            <Text style={styles.line} numberOfLines={4} adjustsFontSizeToFit minimumFontScale={0.8} accessibilityLiveRegion="polite">{currentLine}</Text>
          </View>
        )}

        {prayer?.audioUrl ? (
          <>
            <View style={{ width: '100%', gap: 6 }}>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${progress * 100}%` }, festive && { backgroundColor: Xmas.gold }]} />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Txt variant="caption" color={Colors.moonSoft}>{formatTime(status.currentTime)}</Txt>
                <Txt variant="caption" color={Colors.moonSoft}>{formatTime(status.duration)}</Txt>
              </View>
            </View>
            <View style={styles.controls}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back 15 seconds" onPress={() => voice.seekTo(Math.max(0, status.currentTime - 15))} style={styles.skip}>
                <Txt style={{ fontFamily: Fonts.sansBold }} color={Colors.moonMuted}>−15</Txt>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={status.playing ? 'Pause' : 'Play'}
                onPress={togglePlay}
                style={[styles.playButton, festive && { backgroundColor: Xmas.red }]}>
                <Text style={{ fontSize: 24, color: festive ? Xmas.cream : Colors.nightDeep }}>{status.playing ? '❚❚' : '▶'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Forward 15 seconds" onPress={() => voice.seekTo(status.currentTime + 15)} style={styles.skip}>
                <Txt style={{ fontFamily: Fonts.sansBold }} color={Colors.moonMuted}>+15</Txt>
              </Pressable>
            </View>
          </>
        ) : prayer ? (
          <ScrollView style={{ maxHeight: 200 }}>
            <Txt color={Colors.moonMuted}>{prayer.script}</Txt>
          </ScrollView>
        ) : null}
      </View>

      {isFirst && prayer ? (
        <Button title="Continue" kind="ghostLight" small onPress={afterFirst} style={{ marginBottom: 10 }} />
      ) : null}
      {invite ? (
        <View style={[styles.invite, festive && { backgroundColor: Xmas.pineRaised }]}>
          <Txt variant="small" color={Colors.moon}>{inviteText}</Txt>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Try 7 days free" kind="light" small onPress={() => router.push({ pathname: '/onboarding/paywall', params: { from: 'app' } })} />
            <Button title="Not tonight" kind="ghostLight" small onPress={() => setFinished(false)} />
          </View>
        </View>
      ) : null}
      {kids && finished ? <AmenButton onPress={sayAmen} /> : null}
      {isFirst ? (
        // Sound and the sleep timer are shown on the first prayer, but unlock after sign-up.
        <View style={styles.options}>
          {['Sound', 'Sleep timer'].map((label) => (
            <View key={label} accessible accessibilityLabel={`${label}, after sign-up`} style={[styles.option, styles.optionLocked, festive && styles.optionFestive]}>
              <LockIcon color={Colors.moonSoft} />
              <View style={{ alignItems: 'center', gap: 2 }}>
                <Txt variant="caption" color={Colors.moonSoft}>{label}</Txt>
                <Txt variant="small" color={Colors.moon}>After sign-up</Txt>
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.options}>
          <Pressable accessibilityRole="button" accessibilityLabel="Change soundscape" onPress={() => setSoundIndex((i) => (i + 1) % SOUNDSCAPES.length)} style={[styles.option, festive && styles.optionFestive]}>
            <Txt variant="caption" color={Colors.moonSoft}>Sound</Txt>
            <Txt variant="small" color={Colors.moon}>{SOUNDSCAPES[soundIndex].label}</Txt>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Change sleep timer" onPress={() => setTimerIndex((i) => (i + 1) % SLEEP_TIMERS.length)} style={[styles.option, festive && styles.optionFestive]}>
            <Txt variant="caption" color={Colors.moonSoft}>Sleep timer</Txt>
            <Txt variant="small" color={Colors.moon}>{SLEEP_TIMERS[timerIndex] ? `${SLEEP_TIMERS[timerIndex]} min` : 'Off'}</Txt>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

const KIDS_SKY = '#20264a';

/** A small lock drawn with views. */
function LockIcon({ color }: { color: string }) {
  return (
    <View accessible={false} style={{ width: 12, height: 14, alignItems: 'center' }}>
      <View style={{ width: 8, height: 7, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderWidth: 1.6, borderBottomWidth: 0, borderColor: color }} />
      <View style={{ width: 12, height: 8, borderRadius: 2, backgroundColor: color }} />
    </View>
  );
}
const FLAME = require('@/assets/images/streak/streak-flame.png');
const HALO = require('@/assets/images/streak/streak-halo.png');

/** The candle lit in "slide to pray", still burning while the child's prayer plays. */
function KidsCandle() {
  const flick = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(flick, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(flick, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [flick]);
  return (
    <View style={{ width: 240, height: 230, alignItems: 'center', justifyContent: 'flex-end' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.Image source={HALO} style={{ position: 'absolute', width: 260, height: 260, top: -70, opacity: flick.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }} />
      <Animated.Image
        source={FLAME}
        style={{ position: 'absolute', width: 46, height: 92, bottom: 118, transform: [{ translateY: 46 }, { scaleY: flick.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.06] }) }, { translateY: -46 }] }}
      />
      <View style={{ width: 4, height: 14, borderRadius: 2, backgroundColor: '#3a2716', marginBottom: -1 }} />
      <View style={{ width: 66, height: 112, borderRadius: 11, backgroundColor: '#f6f1e6', overflow: 'hidden' }}>
        <View style={{ height: 14, backgroundColor: '#efe5d1' }} />
      </View>
    </View>
  );
}

/** At the end of a child's prayer: tap "Amen" to finish and go home. */
function AmenButton({ onPress }: { onPress: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, glow]);
  return (
    <Animated.View style={{ alignItems: 'center', marginBottom: 18, opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
      <Animated.View style={[styles.amenGlow, { opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.6] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }] }]} />
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Amen. Finish and go home" style={styles.amen}>
        <Text style={styles.amenText}>Amen 🙏</Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  amen: { paddingHorizontal: 44, paddingVertical: 18, borderRadius: 34, backgroundColor: '#F4F1EA' },
  amenText: { fontFamily: Fonts.serifMedium, fontSize: 24, color: '#20264a' },
  amenGlow: { position: 'absolute', top: -8, bottom: -8, left: -8, right: -8, borderRadius: 42, backgroundColor: '#E9C46A' },
  root: { flex: 1, backgroundColor: Colors.nightDeep, paddingHorizontal: 24 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28 },
  orbOuter: { width: 220, height: 220, borderRadius: 110, backgroundColor: Colors.night, borderWidth: 1, borderColor: Colors.nightBorder, alignItems: 'center', justifyContent: 'center' },
  orbInner: { width: 150, height: 150, borderRadius: 75, backgroundColor: Colors.nightRaised, alignItems: 'center', justifyContent: 'center' },
  // A fixed box, so changing words never move the candle, the moon or the controls.
  lineBox: { height: 120, width: '100%', justifyContent: 'center' },
  line: { fontFamily: Fonts.serif, fontSize: 20, lineHeight: 30, color: Colors.moon, textAlign: 'center' },
  track: { height: 4, borderRadius: 2, backgroundColor: Colors.nightBorder },
  fill: { height: 4, borderRadius: 2, backgroundColor: Colors.moon },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 28 },
  skip: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  playButton: { width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.moon, alignItems: 'center', justifyContent: 'center' },
  options: { flexDirection: 'row', gap: 10, paddingBottom: 16 },
  invite: { backgroundColor: Colors.nightRaised, borderRadius: 16, padding: 16, gap: 12, marginBottom: 12 },
  // The wreath image is 340 wide; its opening sits around the inner circle and its bow hangs below.
  orbWreath: { backgroundColor: 'transparent', borderWidth: 0, marginTop: 16, marginBottom: 44, overflow: 'visible' },
  wreath: { position: 'absolute', width: 340, height: 340, left: -60, top: -49 },
  optionFestive: { backgroundColor: Xmas.pine, borderColor: Xmas.pineBorder },
  optionLocked: { flexDirection: 'row', gap: 12, opacity: 0.85 },
  option: { flex: 1, minHeight: 56, borderRadius: 14, borderWidth: 1, borderColor: Colors.nightBorder, backgroundColor: Colors.night, alignItems: 'center', justifyContent: 'center', gap: 2 },
  helpTitle: { fontFamily: Fonts.serifMedium, fontSize: 26, lineHeight: 34, color: Colors.moon, marginTop: 24 },
  resource: { backgroundColor: Colors.nightRaised, borderRadius: 16, padding: 16, gap: 4 },
});

/** The prayer as subtitles: at most three sentences at a time, and short enough to fit the box. */
function subtitleChunks(script: string, maxSentences = 3, maxChars = 160): string[] {
  const chunks: string[] = [];
  for (const para of script.split(/\n+/).map((p) => p.trim()).filter(Boolean)) {
    const sentences = para.match(/[^.!?…]+(?:[.!?…]+["'”’)]*|$)/g)?.map((x) => x.trim()).filter(Boolean) ?? [para];
    let cur: string[] = [];
    for (const sentence of sentences) {
      const next = [...cur, sentence].join(' ');
      if (cur.length && (cur.length >= maxSentences || next.length > maxChars)) {
        chunks.push(cur.join(' '));
        cur = [];
      }
      cur.push(sentence);
    }
    if (cur.length) chunks.push(cur.join(' '));
  }
  return chunks;
}
