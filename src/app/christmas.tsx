import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Snowfall } from '@/components/snowfall';
import { Button, Txt } from '@/components/ui';
import { Fonts } from '@/constants/theme';
import { SITE_URL } from '@/lib/api';
import { christmasIconOn, iconSwitchSupported, setChristmasIcon, Xmas } from '@/lib/christmas';
import { scheduleDailyReminders } from '@/lib/reminders';
import { useStore } from '@/lib/store';

const WEEKS = [
  ['Hope', 'Nights 1–7', 'Light in the darkness and God’s promises'],
  ['Peace', 'Nights 8–14', 'The Prince of Peace, Mary’s yes and Joseph’s trust'],
  ['Joy', 'Nights 15–21', 'Mary’s song, the journey to Bethlehem, no room at the inn'],
  ['Love', 'Nights 22–24', 'God so loved the world, and the shepherds on Christmas Eve'],
] as const;

/** Introduces the "24 Nights to Christmas" campaign. Shown once in the season, and from the home banner. */
export default function Christmas() {
  const { profile } = useStore();
  const [reminded, setReminded] = useState(false);
  const [icon, setIcon] = useState(christmasIconOn);

  const remind = async () => {
    setReminded(await scheduleDailyReminders(profile.name, profile.morningReminderHour ?? 7));
  };

  const invite = () =>
    Share.share({
      message: `I'm praying "24 Nights to Christmas" with the Joanna app: a short bedtime prayer each night from 1 to 24 December, through the Christmas story. Pray along with me 🎄 ${SITE_URL}`,
    }).catch(() => {});

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <Snowfall count={24} />
      <View style={styles.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} style={styles.close}>
          <Txt color={Xmas.cream} style={{ fontSize: 18 }}>✕</Txt>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.inner}>
        <Image source={require('@/assets/images/wreath.png')} style={styles.wreath} accessible={false} />
        <Txt variant="caption" color={Xmas.gold} style={styles.kicker}>A CHRISTMAS PRAYER JOURNEY</Txt>
        <Txt variant="title" color={Xmas.cream} style={{ textAlign: 'center' }}>24 Nights to Christmas</Txt>
        <Txt color={Xmas.creamSoft} style={{ textAlign: 'center' }}>
          From 1 to 24 December, your bedtime prayer walks through the Christmas story, one night at a time, from the first promise of light to the shepherds on Christmas Eve. Each night has its own theme and verse, and is still written just for you and the people you pray for.
        </Txt>

        <View style={styles.weeks}>
          {WEEKS.map(([name, nights, about]) => (
            <View key={name} style={styles.week}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Txt color={Xmas.gold} style={{ fontFamily: Fonts.sansBold }}>{name}</Txt>
                <Txt variant="caption" color={Xmas.creamSoft}>{nights}</Txt>
              </View>
              <Txt variant="small" color={Xmas.cream}>{about}</Txt>
            </View>
          ))}
        </View>

        <Txt variant="small" color={Xmas.creamSoft} style={{ textAlign: 'center' }}>
          Join the 24 Nights circle to pray alongside everyone else taking part.
        </Txt>

        <View style={{ gap: 10, alignSelf: 'stretch' }}>
          <Button
            title={reminded ? 'Nightly reminder is on ✓' : 'Remind me each night'}
            kind="light"
            disabled={reminded}
            onPress={remind}
          />
          {iconSwitchSupported && !icon ? (
            <Button
              title="Use the Christmas candle icon"
              kind="ghostLight"
              onPress={async () => setIcon(await setChristmasIcon(true).catch(() => false))}
            />
          ) : null}
          <Button title="Invite family and friends" kind="ghostLight" onPress={invite} />
          <Button title="See the 24 Nights circle" kind="ghostLight" onPress={() => router.replace('/circles' as never)} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Xmas.pineDeep },
  top: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 20, paddingTop: 8 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Xmas.pineBorder },
  inner: { paddingHorizontal: 24, paddingBottom: 48, gap: 16, alignItems: 'center' },
  wreath: { width: 150, height: 150 },
  kicker: { fontFamily: Fonts.sansBold, letterSpacing: 1 },
  weeks: { alignSelf: 'stretch', gap: 8 },
  week: { backgroundColor: Xmas.pine, borderColor: Xmas.pineBorder, borderWidth: 1, borderRadius: 16, padding: 14, gap: 4 },
});
