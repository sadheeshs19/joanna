import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef, type Ref } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { Colors, Fonts } from '@/constants/theme';
import { askToHearWhenPeoplePray } from '@/lib/reminders';
import type { Verse } from '@/lib/scripture';

export type CardStyle = 'light' | 'night';
export type CardShape = 'square' | 'story';

type ViewRef = ComponentRef<typeof View>;

type Props = { verse: Verse; cardStyle: CardStyle; shape?: CardShape; heading?: string; width?: number; ref?: Ref<ViewRef> };

/** The shareable card itself. Rendered on screen, then captured as an image. */
export function VerseCard({ verse, cardStyle, shape = 'square', heading, width = 300, ref }: Props) {
  const night = cardStyle === 'night';
  const fg = night ? Colors.moon : Colors.ink;
  const soft = night ? Colors.moonSoft : Colors.brown;
  const height = shape === 'square' ? width : (width * 16) / 9;
  const long = verse.text.length > 140;
  return (
    <View
      ref={ref}
      collapsable={false}
      style={[styles.card, { width, height, backgroundColor: night ? Colors.night : Colors.parchment, padding: width * 0.09 }]}>
      <Text style={{ fontFamily: Fonts.sansMedium, fontSize: width * 0.04, color: soft }}>{heading ?? ''}</Text>
      <View style={{ gap: width * 0.04 }}>
        <Text style={{ fontFamily: Fonts.serif, fontSize: width * (long ? 0.056 : 0.07), lineHeight: width * (long ? 0.083 : 0.1), color: fg }}>
          “{verse.text}”
        </Text>
        <Text style={{ fontFamily: Fonts.sans, fontSize: width * 0.042, color: soft }}>{verse.ref}</Text>
      </View>
      <View style={[styles.footer, { borderTopColor: night ? Colors.nightBorder : Colors.borderStrong }]}>
        <Text style={{ fontFamily: Fonts.serifMedium, fontSize: width * 0.052, color: fg }}>Joanna</Text>
        <Text style={{ fontFamily: Fonts.sans, fontSize: width * 0.034, color: soft }}>{'Bedtime prayer & Bible'}</Text>
      </View>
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
