import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef, type Ref } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { Colors, Fonts } from '@/constants/theme';
import { Bauble } from '@/components/baubles';
import { Xmas } from '@/lib/christmas';
import { askToHearWhenPeoplePray } from '@/lib/reminders';
import type { Verse } from '@/lib/scripture';

export type CardStyle = 'light' | 'night' | 'christmas' | 'christmasRed';
export type CardShape = 'square' | 'story';

type ViewRef = ComponentRef<typeof View>;

type Props = { verse: Verse; cardStyle: CardStyle; shape?: CardShape; heading?: string; width?: number; ref?: Ref<ViewRef> };

/** The shareable card itself. Rendered on screen, then captured as an image. */
export function VerseCard({ verse, cardStyle, shape = 'square', heading, width = 300, ref }: Props) {
  const night = cardStyle === 'night';
  const red = cardStyle === 'christmasRed';
  const xmas = cardStyle === 'christmas' || red;
  const fg = xmas ? Xmas.cream : night ? Colors.moon : Colors.ink;
  const soft = xmas ? Xmas.goldSoft : night ? Colors.moonSoft : Colors.brown;
  const bg = red ? Xmas.redDeep : xmas ? Xmas.pine : night ? Colors.night : Colors.parchment;
  const rule = red ? Xmas.redBorder : xmas ? Xmas.pineBorder : night ? Colors.nightBorder : Colors.borderStrong;
  const height = shape === 'square' ? width : (width * 16) / 9;
  const long = verse.text.length > 140;
  return (
    <View
      ref={ref}
      collapsable={false}
      style={[styles.card, { width, height, backgroundColor: bg, padding: width * 0.09 }]}>
      {xmas ? <ChristmasDecor width={width} height={height} red={red} /> : null}
      <Text style={{ fontFamily: Fonts.sansMedium, fontSize: width * 0.04, color: soft }}>{heading ?? (xmas ? '✦  Merry Christmas' : '')}</Text>
      <View style={{ gap: width * 0.04 }}>
        <Text style={{ fontFamily: Fonts.serif, fontSize: width * (long ? 0.056 : 0.07), lineHeight: width * (long ? 0.083 : 0.1), color: fg }}>
          “{verse.text}”
        </Text>
        <Text style={{ fontFamily: Fonts.sans, fontSize: width * 0.042, color: soft }}>{verse.ref}</Text>
      </View>
      <View style={[styles.footer, { borderTopColor: rule }]}>
        <Text style={{ fontFamily: Fonts.serifMedium, fontSize: width * 0.052, color: fg }}>Joanna</Text>
        <Text style={{ fontFamily: Fonts.sans, fontSize: width * 0.034, color: soft }}>{'Bedtime prayer & Bible'}</Text>
      </View>
    </View>
  );
}

// Gold stars and soft snow, drawn with plain views so the card captures cleanly as an image.
const STARS = [
  [0.62, 0.06, 0.04], [0.08, 0.86, 0.035], [0.93, 0.62, 0.03],
] as const;
const SNOW = [
  [0.15, 0.1], [0.35, 0.05], [0.55, 0.16], [0.62, 0.04], [0.25, 0.22], [0.86, 0.36], [0.05, 0.42], [0.96, 0.85], [0.45, 0.93], [0.72, 0.9], [0.18, 0.68],
] as const;

function ChristmasDecor({ width, height, red }: { width: number; height: number; red: boolean }) {
  // Two baubles hang from the top edge: red and gold on green, gold and green on red.
  const balls = [
    { right: width * 0.16, string: width * 0.035, size: width * 0.075, color: red ? Xmas.gold : Xmas.red },
    { right: width * 0.06, string: width * 0.085, size: width * 0.06, color: red ? Xmas.pineRaised : Xmas.gold },
  ];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {balls.map((b, i) => (
        <View key={`b${i}`} style={{ position: 'absolute', top: 0, right: b.right }}>
          <Bauble size={b.size} color={b.color} string={b.string} />
        </View>
      ))}
      {SNOW.map(([x, y], i) => (
        <View key={`s${i}`} style={{ position: 'absolute', left: x * width, top: y * height, width: width * 0.012, height: width * 0.012, borderRadius: width, backgroundColor: '#FFFFFF', opacity: 0.45 }} />
      ))}
      {STARS.map(([x, y, s], i) => (
        <Text key={`t${i}`} style={{ position: 'absolute', left: x * width, top: y * height, fontSize: s * width, lineHeight: s * width * 1.2, color: Xmas.gold }}>
          {'✦\uFE0E'}
        </Text>
      ))}
    </View>
  );
}

/** Capture a card view as a PNG and open the share sheet. */
export async function shareCardImage(view: ViewRef | null) {
  if (!view) return;
  const uri = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile' });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share verse' });
  }
}

export function useCardShare() {
  const ref = useRef<ViewRef>(null);
  const [busy, setBusy] = useState(false);
  const share = async () => {
    setBusy(true);
    try {
      await shareCardImage(ref.current);
    } finally {
      setBusy(false);
    }
  };
  return { ref, busy, share };
}

/** Share a prayer link as text, for WhatsApp and messages. */
export async function shareInviteLink(title: string | null, url: string, fromName: string) {
  await askToHearWhenPeoplePray().catch(() => {});
  const message = title
    ? `Please pray for ${title} 🙏 Tap to let ${fromName || 'me'} know you prayed: ${url}`
    : `${fromName || 'I'} could use your prayers right now 🙏 Tap to let me know you prayed: ${url}`;
  return Share.share({ message });
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, justifyContent: 'space-between', overflow: 'hidden' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, paddingTop: 10 },
});
