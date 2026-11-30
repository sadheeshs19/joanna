import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Sheen } from '@/components/sheen';
import { Txt } from '@/components/ui';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { formatTime } from '@/lib/audio';
import { circlePrayer, markPrayed, sendPresence } from '@/lib/circles';
import { useStore } from '@/lib/store';
import { withTonight } from '@/lib/streak';

/**
 * Tonight's circle prayer: one short spoken prayer for the whole circle, the same for everyone in it.
 * Playing it counts you among the people praying tonight.
 */
export function CirclePrayer({
  circleId,
  title,
  onPrayed,
  onLive,
  autoStart,
}: {
  circleId: string;
  title: string;
  onPrayed?: () => void;
  /** How many people are playing this prayer right now, while this phone is playing it. */
  onLive?: (now: number) => void;
  /** Load and play the prayer straight away (someone pressed Pray). */
  autoStart?: boolean;
}) {
  const { profile, updateProfile } = useStore();
  const voice = useAudioPlayer(null, { updateInterval: 500 });
  const status = useAudioPlayerStatus(voice);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const wantPlay = useRef(false);
  const counted = useRef(false);

  const load = async () => {
    setState('loading');
    try {
      const p = await circlePrayer(circleId);
      voice.replace({ uri: p.audioUrl });
      voice.setActiveForLockScreen(true, { title, artist: 'Joanna · Prayer circle' });
      wantPlay.current = true;
      setState('ready');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Please try again.');
      setState('error');
    }
  };

  // Pressing Pray on a circle card starts the prayer at once, without a second tap.
  useEffect(() => {
    if (autoStart) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start once the audio has loaded.
  useEffect(() => {
    if (status.isLoaded && wantPlay.current) {
      wantPlay.current = false;
      voice.play();
      if (!counted.current) {
        counted.current = true;
        // praying with a circle keeps the streak going too
        updateProfile({ prayedNights: withTonight(profile.prayedNights) });
        markPrayed([circleId])
          .then(() => onPrayed?.())
          .catch(() => {});
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.isLoaded, voice, circleId, onPrayed]);

  // While playing, check in every 30 seconds so others see "praying now"; check out when it stops.
  useEffect(() => {
    if (!status.playing) return;
    const ping = () =>
      sendPresence(circleId, true)
        .then((r) => onLive?.(r.now))
        .catch(() => {});
    ping();
    const t = setInterval(ping, 30_000);
    return () => {
      clearInterval(t);
      sendPresence(circleId, false).catch(() => {});
    };
  }, [status.playing, circleId, onLive]);

  // Back to the start when it finishes.
  useEffect(() => {
    if (status.didJustFinish) voice.seekTo(0);
  }, [status.didJustFinish, voice]);

  const toggle = () => {
    if (state === 'idle' || state === 'error') return load();
    if (status.playing) voice.pause();
    else voice.play();
  };

  const progress = status.duration ? Math.min(1, status.currentTime / status.duration) : 0;
  const label =
    state === 'loading' ? 'Preparing tonight’s prayer…' : state === 'error' ? 'Try again' : status.playing ? 'Pause' : state === 'ready' ? 'Play' : 'Play tonight’s circle prayer';

  return (
    <View style={styles.card}>
      <Sheen dark sweep={false} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={toggle}
          disabled={state === 'loading'}
          style={({ pressed }) => [styles.play, pressed && { opacity: 0.85 }]}>
          {state === 'loading' ? (
            <ActivityIndicator color={Colors.night} />
          ) : (
            <Txt style={{ fontSize: 24, lineHeight: 28 }} color={Colors.night}>
              {status.playing ? '❚❚' : '▶'}
            </Txt>
          )}
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt color={Colors.moon} style={{ fontFamily: Fonts.sansBold, fontSize: 17, lineHeight: 23 }}>Tonight&apos;s circle prayer</Txt>
          <Txt color={Colors.moonSoft} style={{ fontSize: 14, lineHeight: 20 }}>
            {state === 'loading'
              ? 'Preparing it for everyone in the circle. This takes about half a minute the first time.'
              : state === 'error'
                ? message
                : state === 'ready' && status.duration
                  ? `${formatTime(status.currentTime)} / ${formatTime(status.duration)}`
                  : 'About 2 minutes · the same prayer for everyone in this circle'}
          </Txt>
        </View>
      </View>
      {state === 'ready' ? (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${progress * 100}%` }]} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: Colors.night, borderRadius: Radius.xl, padding: Space.lg, gap: 12, overflow: 'hidden' },
  play: { width: 64, height: 64, borderRadius: 32, backgroundColor: Colors.moon, alignItems: 'center', justifyContent: 'center' },
  track: { height: 6, borderRadius: 3, backgroundColor: Colors.nightBorder, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: Colors.moon },
});
