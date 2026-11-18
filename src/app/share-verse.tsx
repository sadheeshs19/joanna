import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Button, Screen, Txt } from '@/components/ui';
import { CARD_LOOKS, useCardShare, VerseCard, type CardShape, type CardStyle } from '@/components/verse-card';
import { Colors, Fonts } from '@/constants/theme';
import { isChristmasSeason } from '@/lib/christmas';
import { findVerse, IAM_VERSES, verseOfDay, type Verse } from '@/lib/scripture';

export default function ShareVerse() {
  const params = useLocalSearchParams<{ text?: string; ref?: string }>();
  const fromList = findVerse(params.ref);
  const first: Verse = fromList ?? (params.text && params.ref ? { text: params.text, ref: params.ref } : verseOfDay());
  // "Who God says I am" verses can be flipped through, to find the one to share
  const [verse, setVerse] = useState<Verse>(first);
  const iam = IAM_VERSES.findIndex((v) => v.ref === verse.ref);
  const nextVerse = () => setVerse(IAM_VERSES[(iam + 1) % IAM_VERSES.length]);

  // In the Christmas season (20 November to 6 January) the festive card is offered first.
  const season = isChristmasSeason();
  const styleChoices: CardStyle[] = season ? ['gold', 'ivory', 'dawn', 'christmas', 'christmasRed'] : ['gold', 'ivory', 'dawn'];
  const [cardStyle, setCardStyle] = useState<CardStyle>('gold');
  const [shape, setShape] = useState<CardShape>('square');
  const { ref, busy, share } = useCardShare();
  const { width } = useWindowDimensions();
  const cardWidth = shape === 'square' ? Math.min(width - 40, 340) : Math.min((width - 40) * 0.62, 240);

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Txt variant="subheading">Share a verse</Txt>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt color={Colors.brown}>Done</Txt>
        </Pressable>
      </View>

      <View style={{ alignItems: 'center' }}>
        <VerseCard ref={ref} verse={verse} cardStyle={cardStyle} shape={shape} width={cardWidth} heading={verse.hook ? undefined : "TODAY'S VERSE"} />
      </View>
      {iam >= 0 ? (
        <Pressable accessibilityRole="button" onPress={nextVerse} style={{ alignSelf: 'center', minHeight: 40, justifyContent: 'center', paddingHorizontal: 12 }}>
          <Txt variant="small" color={Colors.brown} style={{ fontFamily: Fonts.sansBold }}>Show me another ›</Txt>
        </Pressable>
      ) : null}

      <View style={styles.row}>
        {styleChoices.map((s) => (
          <Pressable key={s} accessibilityRole="button" accessibilityState={{ selected: cardStyle === s }} onPress={() => setCardStyle(s)} style={[styles.option, cardStyle === s && styles.optionOn]}>
            <View style={[styles.swatch, { backgroundColor: CARD_LOOKS[s].swatch }]} />
            <Txt variant="small" style={{ fontFamily: cardStyle === s ? Fonts.sansBold : Fonts.sans }}>{CARD_LOOKS[s].name}</Txt>
          </Pressable>
        ))}
        {(['square', 'story'] as const).map((s) => (
          <Pressable key={s} accessibilityRole="button" accessibilityState={{ selected: shape === s }} onPress={() => setShape(s)} style={[styles.option, shape === s && styles.optionOn]}>
            <Txt variant="small" style={{ fontFamily: shape === s ? Fonts.sansBold : Fonts.sans }}>{s === 'square' ? 'Square' : 'Story'}</Txt>
          </Pressable>
        ))}
      </View>

      <Button title="Share card" onPress={share} loading={busy} />
      <Txt variant="caption" color={Colors.brown} style={{ textAlign: 'center' }}>Opens your share sheet: WhatsApp, Instagram, Messages and more.</Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  option: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.paper,
  },
  optionOn: { borderWidth: 2, borderColor: Colors.night, backgroundColor: Colors.selectedBg },
  swatch: { width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: Colors.borderStrong },
});
