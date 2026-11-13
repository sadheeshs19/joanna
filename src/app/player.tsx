import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { HangingBaubles } from '@/components/baubles';
import { Snowfall } from '@/components/snowfall';
import { Button, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { generatePrayer, nightKey, tonightCircleIds } from '@/lib/api';
import { markPrayed } from '@/lib/circles';
import { adventTonight } from '@/lib/advent';
import { isChristmasLook, Xmas } from '@/lib/christmas';
import { formatTime, SLEEP_TIMERS, SOUNDSCAPES } from '@/lib/audio';
import { usePurchases } from '@/lib/purchases';
import { useStore } from '@/lib/store';
import { withTonight } from '@/lib/streak';
import type { GeneratedPrayer, PrayerKind } from '@/lib/types';

const TITLES: Record<PrayerKind, string> = { night: "Tonight's prayer", morning: 'Morning blessing', now: 'A prayer for now' };

export default function Player() {
  const params = useLocalSearchParams<{ kind?: PrayerKind; situation?: string; first?: string }>();
  const kind: PrayerKind = params.kind === 'morning' || params.kind === 'now' ? params.kind : 'night';
  // The first prayer, played free at the end of onboarding; the plans come after it.
  const isFirst = params.first === '1';
  const { profile, requests, updateProfile } = useStore();
  const { isPremium } = usePurchases();
  // From 1 to 25 December the bedtime prayer is pine green and gold, with gentle snow.
  const festive = kind === 'night' && isChristmasLook();
  const insets = useSafeAreaInsets();

  const [prayer, setPrayer] = useState<GeneratedPrayer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showHelpFirst, setShowHelpFirst] = useState(false);
  const [soundIndex, setSoundIndex] = useState(kind === 'night' ? 1 : 0);
  const [timerIndex, setTimerIndex] = useState(kind === 'night' ? 2 : 0);
  const stopAt = useRef<number | null>(null);

  const voice = useAudioPlayer(null, { updateInterval: 500 });
  const ambience = useAudioPlayer(null);
  const status = useAudioPlayerStatus(voice);

  // Write and voice the prayer.
  useEffect(() => {
    let cancelled = false;
    generatePrayer(kind, profile, requests, params.situation)
      .then((p) => {
        if (cancelled) return;
        setPrayer(p);
        if (p.safety?.crisis) setShowHelpFirst(true);
        if (p.audioUrl) {
          voice.replace({ uri: p.audioUrl });
          voice.setActiveForLockScreen(true, { title: TITLES[kind], artist: 'Joanna' }, { showSeekBackward: true, showSeekForward: true });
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

  // Once a bedtime prayer starts: count tonight toward the streak, and note the free prayer as used.
  const counted = useRef(false);
  useEffect(() => {
    if (kind !== 'night' || !status.playing || counted.current) return;
    counted.current = true;
    const circleIds = tonightCircleIds();
    if (circleIds.length) markPrayed(circleIds).catch(() => {});
    updateProfile({
      prayedNights: withTonight(profile.prayedNights),
      ...(!isPremium && !profile.freeNightUsed ? { freeNightUsed: nightKey() } : {}),
    });
  }, [kind, status.playing, isPremium, profile.prayedNights, profile.freeNightUsed, updateProfile]);

  // Background soundscape: load when the choice changes…
  useEffect(() => {
    const s = SOUNDSCAPES[soundIndex];
    ambience.pause();
    if (!s.url) return;
    ambience.replace({ uri: s.url });
    ambience.loop = true;
    ambience.volume = 0.35;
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
    if (isFirst) router.replace('/onboarding/paywall');
    else router.back();
  };

  // When the first (free) prayer ends, move on to the plans.
  useEffect(() => {
    if (isFirst && status.didJustFinish) {
      ambience.pause();
      router.replace('/onboarding/paywall');
    }
  }, [isFirst, status.didJustFinish, ambience]);

  const lines = useMemo(() => prayer?.script.split(/\n+/).filter(Boolean) ?? [], [prayer]);
  const progress = status.duration ? status.currentTime / status.duration : 0;
  // Show the paragraph roughly matching where the voice is.
  const currentLine = lines.length ? lines[Math.min(lines.length - 1, Math.floor(progress * lines.length))] : '';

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
    <SafeAreaView style={[styles.root, festive && { backgroundColor: Xmas.pineDeep }]}>
      <StatusBar style="light" />
      {festive ? <Snowfall count={28} /> : null}
      {festive ? (
        <HangingBaubles
          top={insets.top + 56} // just below the close button
          items={[
            { x: 22, string: 40, size: 26, color: Xmas.red },
            { x: 54, string: 78, size: 18, color: Xmas.gold },
            { x: 22, fromRight: true, string: 58, size: 24, color: Xmas.gold },
            { x: 56, fromRight: true, string: 24, size: 18, color: Xmas.red },
          ]}
        />
      ) : null}
      <View style={styles.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close player" onPress={close} style={styles.iconButton}>
          <Text style={{ color: Colors.moonSoft, fontSize: 22 }}>⌄</Text>
        </Pressable>
        <Txt variant="small" color={festive ? Xmas.goldSoft : Colors.moonSoft}>{isFirst ? 'Your first prayer' : festive ? (adventTonight() ? `24 Nights to Christmas · Night ${adventTonight()?.night}` : 'Christmas night') : TITLES[kind]}</Txt>
        <View style={styles.iconButton} />
      </View>

      <View style={styles.center}>
        <View style={[styles.orbOuter, festive && { backgroundColor: Xmas.pine, borderColor: Xmas.red, borderWidth: 3 }]}>
          <View style={[styles.orbInner, festive && { backgroundColor: Xmas.pineRaised }, status.playing && { backgroundColor: festive ? '#36604A' : '#454E75' }]}>
            <Text style={{ fontSize: 52, color: festive ? Xmas.gold : Colors.moonMuted }}>{festive ? '✦' : '☾'}</Text>
          </View>
        </View>

        {error ? (
          <View style={{ gap: 14, alignItems: 'center' }}>
            <Txt color={Colors.moonMuted} style={{ textAlign: 'center' }}>{error}</Txt>
            <Button title="Close" kind="light" onPress={close} />
          </View>
        ) : !prayer ? (
          <View style={{ gap: 12, alignItems: 'center' }}>
            <ActivityIndicator color={Colors.moon} />
            <Txt color={Colors.moonMuted}>Writing your prayer, {profile.name}…</Txt>
            {isFirst ? <Txt variant="small" color={Colors.moonSoft} style={{ textAlign: 'center' }}>Your first prayer is our gift. It takes a moment to write.</Txt> : null}
          </View>
        ) : (
          <Text style={styles.line} accessibilityLiveRegion="polite">{currentLine}</Text>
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
        <Button title="Continue" kind="ghostLight" small onPress={close} style={{ marginBottom: 10 }} />
      ) : null}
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.nightDeep, paddingHorizontal: 24 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 28 },
  orbOuter: { width: 220, height: 220, borderRadius: 110, backgroundColor: Colors.night, borderWidth: 1, borderColor: Colors.nightBorder, alignItems: 'center', justifyContent: 'center' },
  orbInner: { width: 150, height: 150, borderRadius: 75, backgroundColor: Colors.nightRaised, alignItems: 'center', justifyContent: 'center' },
  line: { fontFamily: Fonts.serif, fontSize: 20, lineHeight: 30, color: Colors.moon, textAlign: 'center', minHeight: 90 },
  track: { height: 4, borderRadius: 2, backgroundColor: Colors.nightBorder },
  fill: { height: 4, borderRadius: 2, backgroundColor: Colors.moon },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 28 },
  skip: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  playButton: { width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.moon, alignItems: 'center', justifyContent: 'center' },
  options: { flexDirection: 'row', gap: 10, paddingBottom: 16 },
  optionFestive: { backgroundColor: Xmas.pine, borderColor: Xmas.pineBorder },
  option: { flex: 1, minHeight: 56, borderRadius: 14, borderWidth: 1, borderColor: Colors.nightBorder, backgroundColor: Colors.night, alignItems: 'center', justifyContent: 'center', gap: 2 },
  helpTitle: { fontFamily: Fonts.serifMedium, fontSize: 26, lineHeight: 34, color: Colors.moon, marginTop: 24 },
  resource: { backgroundColor: Colors.nightRaised, borderRadius: 16, padding: 16, gap: 4 },
});
