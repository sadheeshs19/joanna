import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Txt } from '@/components/ui';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { formatTime } from '@/lib/audio';
import { circlePrayer, markPrayed } from '@/lib/circles';

/**
 * Tonight's circle prayer: one short spoken prayer for the whole circle, the same for everyone in it.
 * Playing it counts you among the people praying tonight.
 */
export function CirclePrayer({ circleId, title, onPrayed }: { circleId: string; title: string; onPrayed?: () => void }) {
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

  // Start once the audio has loaded.
  useEffect(() => {
    if (status.isLoaded && wantPlay.current) {
      wantPlay.current = false;
      voice.play();
      if (!counted.current) {
        counted.current = true;
        markPrayed([circleId])
          .then(() => onPrayed?.())
          .catch(() => {});
      }
    }
  }, [status.isLoaded, voice, circleId, onPrayed]);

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
            <Txt style={{ fontSize: 20, lineHeight: 24 }} color={Colors.night}>
              {status.playing ? '❚❚' : '▶'}
            </Txt>
          )}
        </Pressable>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt color={Colors.moon} style={{ fontFamily: Fonts.sansBold }}>Tonight&apos;s circle prayer</Txt>
          <Txt variant="caption" color={Colors.moonSoft}>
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
  card: { backgroundColor: Colors.night, borderRadius: Radius.xl, padding: Space.lg, gap: 12 },
  play: { width: 52, height: 52, borderRadius: 26, backgroundColor: Colors.moon, alignItems: 'center', justifyContent: 'center' },
  track: { height: 4, borderRadius: 2, backgroundColor: Colors.nightBorder, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: Colors.moon },
});
