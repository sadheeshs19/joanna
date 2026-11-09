import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Screen, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { PASSAGES } from '@/lib/scripture';

export default function Bible() {
  const [passageIndex, setPassageIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const passage = PASSAGES[passageIndex];
  const verse = passage.verses.find((v) => v.n === selected);

  return (
    <Screen>
      <View style={{ paddingTop: 8, gap: 12 }}>
        <Txt variant="title">{passage.title}</Txt>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {PASSAGES.map((p, i) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityState={{ selected: i === passageIndex }}
              onPress={() => {
                setPassageIndex(i);
                setSelected(null);
              }}
              style={[styles.pill, i === passageIndex ? styles.pillOn : styles.pillOff]}>
              <Txt variant="small" color={i === passageIndex ? Colors.night : Colors.ink}>{p.title}</Txt>
            </Pressable>
          ))}
        </ScrollView>
        <Txt variant="caption" color={Colors.brown}>King James Version · tap a verse to share it</Txt>
      </View>

      <View style={{ gap: 6 }}>
        {passage.verses.map((v) => {
          const on = v.n === selected;
          return (
            <Pressable
              key={v.n}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setSelected(on ? null : v.n)}
              style={[styles.verse, on && styles.verseOn]}>
              <Text style={styles.verseText}>
                <Text style={styles.verseNum}>{v.n}  </Text>
                {v.text}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {verse ? (
        <Card>
          <Txt variant="label">Share verse {verse.n} as a card</Txt>
          <Button
            title="Make a verse card"
            onPress={() => router.push({ pathname: '/share-verse', params: { text: verse.text, ref: `${passage.title.replace(/^.*· /, '')}:${verse.n}` } })}
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pill: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center' },
  pillOn: { borderWidth: 2, borderColor: Colors.night, backgroundColor: Colors.selectedBg },
  pillOff: { borderWidth: 1, borderColor: Colors.borderStrong, backgroundColor: Colors.paper },
  verse: { borderRadius: 10, paddingVertical: 6, paddingHorizontal: 8, marginHorizontal: -8 },
  verseOn: { backgroundColor: Colors.selectedBg },
  verseText: { fontFamily: Fonts.serif, fontSize: 18, lineHeight: 29, color: Colors.ink },
  verseNum: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Colors.brown },
});
