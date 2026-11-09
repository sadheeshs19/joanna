import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Card, Screen, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { usePurchases } from '@/lib/purchases';
import { verseOfDay } from '@/lib/scripture';
import { useStore } from '@/lib/store';

const MOMENTS = ['Anxious', 'Healing', 'Big day', 'Thankful', "Can't sleep", 'Grieving'];

function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Home() {
  const { profile, requests } = useStore();
  const { isPremium } = usePurchases();
  const [situation, setSituation] = useState('');
  const verse = verseOfDay();
  const open = requests.filter((r) => r.status === 'open' && r.includeTonight);
  const firstFamily = profile.family[0]?.name;

  const premiumOr = (go: () => void) => {
    if (isPremium || __DEV__) go();
    else router.push({ pathname: '/onboarding/paywall', params: { from: 'app' } });
  };

  const prayNow = (text: string) => {
    const t = text.trim();
    if (!t) return;
    premiumOr(() => router.push({ pathname: '/player', params: { kind: 'now', situation: t } }));
    setSituation('');
  };

  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Screen>
      <View style={styles.header}>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt variant="small" color={Colors.brown}>{today}</Txt>
          <Txt variant="title">{greeting()}, {profile.name}</Txt>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" onPress={() => router.push('/settings')} style={styles.avatar}>
          <Txt variant="label">{profile.name.slice(0, 1).toUpperCase()}</Txt>
        </Pressable>
      </View>

      <Card dark>
        <Txt variant="caption" color={Colors.moonSoft}>☾  Tonight&apos;s prayer · about 8 min</Txt>
        <Text style={styles.tonight}>
          Lord, watch over {profile.name} tonight{firstFamily ? `, and give ${firstFamily} your peace` : ''}.
        </Text>
        <Txt variant="small" color={Colors.moonSoft}>
          {open.length ? `Includes ${open.length} open request${open.length > 1 ? 's' : ''} from your journal` : 'Add a request in your journal to include it tonight'}
        </Txt>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Button title="Begin prayer" kind="light" onPress={() => premiumOr(() => router.push({ pathname: '/player', params: { kind: 'night' } }))} />
          <Button title="Morning blessing" kind="ghostLight" small onPress={() => premiumOr(() => router.push({ pathname: '/player', params: { kind: 'morning' } }))} style={{ minHeight: 52 }} />
        </View>
      </Card>

      <Card>
        <View style={styles.rowBetween}>
          <Txt variant="caption" color={Colors.brown}>Today&apos;s verse</Txt>
          <Button title="Share" kind="secondary" small onPress={() => router.push({ pathname: '/share-verse', params: { ref: verse.ref } })} style={{ minHeight: 36 }} />
        </View>
        <Txt variant="verse">“{verse.text}”</Txt>
        <Txt variant="small" color={Colors.brown}>{verse.ref}</Txt>
      </Card>

      <View style={{ gap: 10 }}>
        <View style={styles.rowBetween}>
          <Txt variant="subheading">Pray now</Txt>
          <Txt variant="caption" color={Colors.brown}>2 to 3 min · plays once</Txt>
        </View>
        <Card>
          <Txt variant="label">What&apos;s happening right now?</Txt>
          <TextInput
            value={situation}
            onChangeText={setSituation}
            placeholder="I have a job interview in an hour and I'm nervous…"
            placeholderTextColor="#8C7A64"
            multiline
            maxLength={500}
            accessibilityLabel="What's happening right now?"
            style={styles.situation}
          />
          <View style={styles.rowBetween}>
            <Txt variant="caption" color={Colors.brown} style={{ flex: 1 }}>Private · not saved</Txt>
            <Button title="Pray for this" small onPress={() => prayNow(situation)} disabled={!situation.trim()} />
          </View>
        </Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {MOMENTS.map((m) => (
            <Pressable key={m} accessibilityRole="button" onPress={() => prayNow(m)} style={styles.moment}>
              <Txt variant="small" style={{ fontFamily: Fonts.sansMedium }}>{m}</Txt>
            </Pressable>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingTop: 8 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tonight: { fontFamily: Fonts.serifMedium, fontSize: 22, lineHeight: 30, color: Colors.moon },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  situation: {
    minHeight: 64,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.parchment,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    fontFamily: Fonts.sans,
    fontSize: 15,
    color: Colors.ink,
    textAlignVertical: 'top',
  },
  moment: {
    minHeight: 36,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.paper,
  },
});
