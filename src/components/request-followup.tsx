import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { dayKey } from '@/lib/access';
import { nightKey } from '@/lib/api';
import { useStore, whoName } from '@/lib/store';
import type { PrayerRequest } from '@/lib/types';

const KEY = 'joanna.followup.v1';
const DAY = 86_400_000;

/**
 * The morning after a prayer that named a request, Home asks how it went: answered, or still praying.
 * Each request is asked about at most once every three days.
 */
export function RequestFollowUp() {
  const { profile, requests, markAnswered } = useStore();
  const [asked, setAsked] = useState<Record<string, string> | null>(null);
  const [done, setDone] = useState<{ id: string; answered: boolean } | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => setAsked(raw ? JSON.parse(raw) : {}))
      .catch(() => setAsked({}));
  }, []);

  if (!asked) return null;
  const now = new Date();
  const h = now.getHours();
  // mornings and daytime only; the evening belongs to tonight's prayer
  if (h < 5 || h >= 20) return null;
  const lastNight = nightKey(new Date(now.getTime() - DAY));
  if (!(profile.prayedNights ?? []).includes(lastNight)) return null;

  const today = dayKey();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const recent = (id: string) => {
    const at = asked[id];
    if (!at) return false;
    const [y, m, d] = at.split('-').map(Number);
    return startOfToday - new Date(y, m - 1, d).getTime() < 3 * DAY;
  };
  const candidates = requests.filter(
    (r) => r.status === 'open' && r.includeTonight && new Date(r.createdAt).getTime() < startOfToday - 4 * 3600_000 && !recent(r.id),
  );
  // a request whose day has come comes first, then the one waiting longest
  const pick: PrayerRequest | undefined =
    candidates.find((r) => r.date && r.date.slice(0, 10) <= today) ??
    [...candidates].sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];

  const shown = done ? requests.find((r) => r.id === done.id) : pick;
  if (!shown) return null;

  const remember = (id: string) => {
    const next = { ...asked, [id]: today };
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
    return next;
  };
  const answered = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    markAnswered(shown.id);
    remember(shown.id);
    setDone({ id: shown.id, answered: true });
  };
  const still = () => {
    remember(shown.id);
    setDone({ id: shown.id, answered: false });
  };

  const who = shown.forWhom.map((id) => whoName(profile, id)).filter((n) => n && n !== profile.name);

  if (done) {
    return (
      <Card style={[styles.card, done.answered && styles.answered]}>
        <Txt style={styles.title}>{done.answered ? 'Praise God! 🙌' : 'We’ll keep praying.'}</Txt>
        <Txt variant="small" color={Colors.brown}>
          {done.answered
            ? `“${shown.title}” is now in your journal as an answered prayer. Write down what happened, so you remember.`
            : `“${shown.title}” stays in tonight’s prayer. Joanna will ask again in a few days.`}
        </Txt>
        {done.answered ? <Button title="Write about it" kind="secondary" small onPress={() => router.push({ pathname: '/journal-write', params: { prompt: `How did God answer “${shown.title}”?` } } as never)} /> : null}
      </Card>
    );
  }

  return (
    <Card style={styles.card}>
      <Txt variant="caption" color={Colors.brown} style={{ fontFamily: Fonts.sansBold }}>LAST NIGHT YOU PRAYED FOR</Txt>
      <Txt style={styles.title}>{shown.title}</Txt>
      <Txt variant="small" color={Colors.brown}>{who.length ? `For ${who.join(', ')}. ` : ''}Any news?</Txt>
      <View style={styles.row}>
        <Button title="Answered 🙌" kind="answered" small onPress={answered} style={{ flex: 1 }} />
        <Button title="Still praying" kind="secondary" small onPress={still} style={{ flex: 1 }} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6, paddingVertical: 14 },
  answered: { borderColor: '#C9B37A', borderWidth: 1 },
  title: { fontFamily: Fonts.serifMedium, fontSize: 19, lineHeight: 25, color: Colors.ink },
  row: { flexDirection: 'row', gap: 10, marginTop: 6 },
});
