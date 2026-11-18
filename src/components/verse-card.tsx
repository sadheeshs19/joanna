import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef, type Ref } from 'react';
import { Image, Share, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { LinearGradient } from 'expo-linear-gradient';

import { Fonts } from '@/constants/theme';
import { Xmas } from '@/lib/christmas';
import { askToHearWhenPeoplePray } from '@/lib/reminders';
import type { Verse } from '@/lib/scripture';

export type CardStyle = 'gold' | 'ivory' | 'dawn' | 'christmas' | 'christmasRed';
export type CardShape = 'square' | 'story';

type ViewRef = ComponentRef<typeof View>;

type Props = { verse: Verse; cardStyle: CardStyle; shape?: CardShape; heading?: string; width?: number; ref?: Ref<ViewRef> };

type Look = { bg: [string, string, ...string[]]; fg: string; soft: string; hook: string; frame: string; glow: string; stars: boolean };

export const CARD_LOOKS: Record<CardStyle, Look & { name: string; swatch: string }> = {
  gold: { name: 'Night gold', swatch: '#1b2150', bg: ['#2d3870', '#1b2150', '#0e1230'], fg: '#efe7d6', soft: '#d6b46c', hook: '#ecc874', frame: 'rgba(214,180,108,0.55)', glow: 'rgba(255,214,140,0.10)', stars: true },
  ivory: { name: 'Ivory', swatch: '#f6eedf', bg: ['#fffaf0', '#f6eedf', '#ecdfc8'], fg: '#2f2721', soft: '#a27c3a', hook: '#9a6b28', frame: 'rgba(162,124,58,0.55)', glow: 'rgba(255,236,190,0.45)', stars: false },
  dawn: { name: 'Dawn', swatch: '#f0bfb8', bg: ['#fde3c4', '#f6c4b4', '#d9b3cf', '#b7a6d6'], fg: '#2a2440', soft: '#7a5a7e', hook: '#4a3366', frame: 'rgba(255,255,255,0.75)', glow: 'rgba(255,255,255,0.30)', stars: false },
  christmas: { name: 'Christmas green', swatch: Xmas.pine, bg: [Xmas.pineRaised, Xmas.pine, Xmas.pineDeep], fg: Xmas.cream, soft: Xmas.goldSoft, hook: Xmas.gold, frame: 'rgba(233,196,106,0.5)', glow: 'rgba(255,214,140,0.08)', stars: false },
  christmasRed: { name: 'Christmas red', swatch: Xmas.redDeep, bg: [Xmas.red, Xmas.redDeep, '#5c1118'], fg: Xmas.cream, soft: Xmas.goldSoft, hook: Xmas.gold, frame: 'rgba(233,196,106,0.5)', glow: 'rgba(255,214,140,0.08)', stars: false },
};

// Small stars kept to the edges, clear of the words (x, y as a share of the card, size as a share of the width).
const STARS = [
  [0.1, 0.07, 0.006], [0.27, 0.04, 0.004], [0.48, 0.09, 0.003], [0.7, 0.05, 0.005], [0.9, 0.1, 0.004],
  [0.06, 0.3, 0.004], [0.94, 0.33, 0.005], [0.05, 0.62, 0.003], [0.95, 0.7, 0.004], [0.13, 0.88, 0.005],
  [0.3, 0.95, 0.003], [0.72, 0.93, 0.004], [0.88, 0.86, 0.006], [0.82, 0.18, 0.003], [0.18, 0.18, 0.003],
] as const;

/** The shareable card itself. Rendered on screen, then captured as an image. */
export function VerseCard({ verse, cardStyle, shape = 'square', heading, width = 300, ref }: Props) {
  const look = CARD_LOOKS[cardStyle] ?? CARD_LOOKS.gold;
  const xmas = cardStyle === 'christmas' || cardStyle === 'christmasRed';
  const story = shape === 'story';
  const w = width;
  const height = story ? (w * 16) / 9 : w;
  const len = verse.text.length;
  const hook = verse.hook;
  // without a hook line, the verse itself is the big words
  const verseSize = hook ? w * (story ? 0.046 : len > 100 ? 0.036 : 0.039) : w * (len > 140 ? (story ? 0.056 : 0.048) : story ? 0.07 : 0.062);
  const kicker = heading ?? (hook ? 'WHO GOD SAYS I AM' : xmas ? 'MERRY CHRISTMAS' : '');
  const inset = w * 0.034;
  return (
    <View ref={ref} collapsable={false} style={{ width: w, height, borderRadius: w * 0.05, overflow: 'hidden', alignItems: 'center' }}>
      <LinearGradient colors={look.bg} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={{ position: 'absolute', width: w * 0.95, height: w * 0.95, borderRadius: w, left: w * 0.025, top: height * 0.44 - w * 0.475, backgroundColor: look.glow }} />
      {look.stars
        ? STARS.map(([x, y, s], i) => (
            <View key={i} style={{ position: 'absolute', left: x * w, top: y * height, width: Math.max(1.5, s * w), height: Math.max(1.5, s * w), borderRadius: w, backgroundColor: '#fff', opacity: 0.35 + (i % 3) * 0.2 }} />
          ))
        : null}
      {xmas ? <ChristmasDecor width={w} height={height} /> : null}
      {/* a fine double frame */}
      <View pointerEvents="none" style={{ position: 'absolute', top: inset, left: inset, right: inset, bottom: inset, borderRadius: w * 0.033, borderWidth: 1, borderColor: look.frame }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: inset + w * 0.012, left: inset + w * 0.012, right: inset + w * 0.012, bottom: inset + w * 0.012, borderRadius: w * 0.025, borderWidth: StyleSheet.hairlineWidth, borderColor: look.frame, opacity: 0.6 }} />

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: w * (story ? 0.11 : 0.1), paddingTop: w * 0.08, gap: w * (story ? 0.04 : 0.026) }}>
        {kicker ? <Text style={{ fontFamily: Fonts.sansBold, fontSize: w * (story ? 0.03 : 0.027), letterSpacing: w * 0.007, color: look.soft, textAlign: 'center' }}>{kicker}</Text> : null}
        {story && hook ? <Text style={{ color: look.soft, fontSize: w * 0.028, letterSpacing: w * 0.02 }}>{'✦\uFE0E ✦\uFE0E ✦\uFE0E'}</Text> : null}
        {hook ? (
          <Text style={{ fontFamily: Fonts.serifMediumItalic, fontSize: w * (story ? 0.12 : 0.092), lineHeight: w * (story ? 0.135 : 0.104), color: look.hook, textAlign: 'center' }}>{hook}</Text>
        ) : null}
        <Text style={{ fontFamily: Fonts.serif, fontSize: verseSize, lineHeight: verseSize * 1.55, color: look.fg, textAlign: 'center' }}>“{verse.text}”</Text>
        <Text style={{ fontFamily: Fonts.sansBold, fontSize: w * (story ? 0.03 : 0.027), letterSpacing: w * 0.006, color: look.soft }}>{verse.ref.toUpperCase()}</Text>
      </View>
      <Image source={require('@/assets/images/brand-mark.png')} style={{ width: w * (story ? 0.24 : 0.18), height: w * (story ? 0.24 : 0.18) * 0.77, marginBottom: w * (story ? 0.1 : 0.06) }} />
    </View>
  );
}

// Gold stars, soft snow and a wreath, drawn with plain views so the card captures cleanly as an image.
const XSTARS = [[0.08, 0.07, 0.035], [0.86, 0.6, 0.03], [0.07, 0.75, 0.03]] as const;
const SNOW = [
  [0.15, 0.1], [0.35, 0.05], [0.55, 0.06], [0.25, 0.2], [0.9, 0.36], [0.06, 0.42], [0.92, 0.82], [0.3, 0.93], [0.7, 0.95], [0.08, 0.6],
] as const;

function ChristmasDecor({ width, height }: { width: number; height: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={require('@/assets/images/wreath.png')} style={{ position: 'absolute', top: width * 0.06, right: width * 0.06, width: width * 0.16, height: width * 0.16 }} />
      {SNOW.map(([x, y], i) => (
        <View key={`s${i}`} style={{ position: 'absolute', left: x * width, top: y * height, width: width * 0.012, height: width * 0.012, borderRadius: width, backgroundColor: '#FFFFFF', opacity: 0.4 }} />
      ))}
      {XSTARS.map(([x, y, s], i) => (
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

