import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Screen, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { promptOfDay, wroteToday } from '@/lib/journal';
import { useStore } from '@/lib/store';

type Item =
  | { kind: 'entry'; id: string; at: string; text: string; prompt?: string }
  | { kind: 'answered'; id: string; at: string; title: string; note?: string };

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) });
}

/** The journal: private writing, Let it go, and the prayers God has answered, in one timeline. */
export default function Journal() {
  const { profile, requests } = useStore();
  const prompt = promptOfDay();
  const items: Item[] = [
    ...(profile.journal ?? []).map((e) => ({ kind: 'entry' as const, id: e.id, at: e.createdAt, text: e.text, prompt: e.prompt })),
    ...requests
      .filter((r) => r.status === 'answered')
      .map((r) => ({ kind: 'answered' as const, id: r.id, at: r.answeredAt ?? r.createdAt, title: r.title, note: r.answeredNote })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  // group by day
  const groups: { label: string; items: Item[] }[] = [];
  for (const it of items) {
    const label = dayLabel(it.at);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(it);
    else groups.push({ label, items: [it] });
  }
  const wrote = wroteToday(profile);

  return (
    <Screen>
      <View style={styles.header}>
        <Txt variant="title">Journal</Txt>
        <Pressable accessibilityRole="button" accessibilityLabel="New journal entry" onPress={() => router.push('/journal-write' as never)} style={styles.add}>
          <Txt color={Colors.moon} style={{ fontSize: 22 }}>+</Txt>
        </Pressable>
      </View>

      {/* today's question */}
      <Card style={{ gap: 8 }}>
        <Txt variant="caption" color={Colors.brown} style={{ fontFamily: Fonts.sansBold, letterSpacing: 0.6 }}>{wrote ? 'YOU WROTE TODAY ✓' : 'TODAY'}</Txt>
        <Txt style={styles.prompt}>{prompt}</Txt>
        <Button title={wrote ? 'Write more' : 'Write'} small onPress={() => router.push({ pathname: '/journal-write', params: { prompt } } as never)} />
      </Card>

      {/* Let it go: write what you're carrying and burn it at the candle */}
      <Pressable accessibilityRole="button" accessibilityLabel="Let it go. Write what you're carrying and burn it at the candle" onPress={() => router.push('/let-go' as never)} style={styles.letGo}>
        <Txt style={{ fontSize: 26 }}>🕯</Txt>
        <View style={{ flex: 1 }}>
          <Txt style={{ fontFamily: Fonts.sansBold }} color={Colors.moon}>Let it go</Txt>
          <Txt variant="small" color={Colors.moonSoft}>Forgive, give God a worry, or leave a regret. Write it, then burn it at the candle.</Txt>
        </View>
        <Txt color={Colors.moon} style={{ fontFamily: Fonts.sansBold }}>›</Txt>
      </Pressable>

      {groups.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 24, gap: 6 }}>
          <Txt variant="subheading">Your story with God</Txt>
          <Txt variant="small" color={Colors.brown} style={{ textAlign: 'center' }}>
            What you write appears here, along with every prayer God answers. Only you can see it.
          </Txt>
        </Card>
      ) : (
        groups.map((g) => (
          <View key={g.label} style={{ gap: 10 }}>
            <Txt variant="label">{g.label}</Txt>
            {g.items.map((it) =>
              it.kind === 'entry' ? (
                <Pressable key={it.id} accessibilityRole="button" accessibilityHint="Opens the entry" onPress={() => router.push({ pathname: '/journal-write', params: { id: it.id } } as never)}>
                  <Card style={{ gap: 6 }}>
                    {it.prompt ? <Txt variant="caption" color={Colors.brown} style={{ fontFamily: Fonts.sansBold }}>{it.prompt}</Txt> : null}
                    <Txt style={styles.entry} numberOfLines={6}>{it.text}</Txt>
                    <Txt variant="caption" color={Colors.brown}>{new Date(it.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</Txt>
                  </Card>
                </Pressable>
              ) : (
                <Card key={it.id} style={styles.answered}>
                  <Txt variant="caption" color="#9a6b28" style={{ fontFamily: Fonts.sansBold, letterSpacing: 0.6 }}>✓ GOD ANSWERED</Txt>
                  <Txt style={[styles.entry, { fontFamily: Fonts.serifMedium }]}>{it.title}</Txt>
                  {it.note ? <Txt variant="small" color={Colors.inkSoft}>“{it.note}”</Txt> : null}
                </Card>
              ),
            )}
          </View>
        ))
      )}

      <Pressable accessibilityRole="button" onPress={() => router.push('/family' as never)} style={{ minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
        <Txt variant="caption" color={Colors.brown}>Looking for your prayer requests? They’re in the Family tab ›</Txt>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8 },
  add: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.night, alignItems: 'center', justifyContent: 'center' },
  prompt: { fontFamily: Fonts.serifMedium, fontSize: 20, lineHeight: 27, color: Colors.ink },
  entry: { fontFamily: Fonts.serif, fontSize: 16, lineHeight: 24, color: Colors.ink },
  letGo: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 14, backgroundColor: '#1c1824', borderWidth: 1, borderColor: 'rgba(214,180,108,0.35)' },
  answered: { gap: 6, backgroundColor: '#fbf3e2', borderColor: '#e3c98e' },
});
