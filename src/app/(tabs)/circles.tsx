import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CircleIcon, countLine } from '@/components/circle-bits';
import { Button, Card, Txt } from '@/components/ui';
import { Colors, Fonts, Space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { listCircles, prayingWith, rememberJoined, type CircleSummary } from '@/lib/circles';

export default function Circles() {
  const { session } = useAuth();
  const [data, setData] = useState<{ official: CircleSummary[]; mine: CircleSummary[] } | null>(null);
  const [praying, setPraying] = useState<Set<string>>(new Set());
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await listCircles();
      setData(d);
      setError(false);
      rememberJoined(d.mine).catch(() => {});
    } catch {
      setError(true);
    }
    setPraying(new Set((await prayingWith()).map((c) => c.id)));
  }, []);

  // Reload whenever the tab is shown, so joins, leaves and counts are current.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, session?.user.id]),
  );

  const open = (c: CircleSummary) => router.push({ pathname: '/circle/[id]', params: { id: c.id } });
  const featured = data?.official.filter((c) => c.featured) ?? [];
  const official = data?.official.filter((c) => !c.featured) ?? [];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: Colors.parchment }}>
      <ScrollView
        contentContainerStyle={styles.inner}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        <View style={{ paddingTop: 8, gap: 4 }}>
          <Txt variant="title">Prayer circles</Txt>
          <Txt variant="small" color={Colors.brown}>Pray together with others. Circles you join are remembered in your bedtime prayer.</Txt>
        </View>

        {!data && !error ? <ActivityIndicator color={Colors.night} style={{ marginTop: 40 }} /> : null}
        {error && !data ? (
          <Card>
            <Txt variant="small" color={Colors.brown}>Circles could not load. Check your connection.</Txt>
            <Button title="Try again" small kind="secondary" onPress={load} />
          </Card>
        ) : null}

        {featured.map((c) => (
          <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`${c.title}. ${countLine(c)}`} onPress={() => open(c)} style={({ pressed }) => [styles.featured, pressed && { opacity: 0.9 }]}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <CircleIcon icon={c.icon} dark />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt variant="caption" color={Colors.moonSoft} style={{ fontFamily: Fonts.sansBold, letterSpacing: 0.6 }}>THIS SEASON</Txt>
                <Txt variant="subheading" color={Colors.moon}>{c.title}</Txt>
              </View>
            </View>
            <Txt variant="small" color={Colors.moonMuted}>{c.description}</Txt>
            <Txt variant="caption" color={Colors.moonSoft}>{countLine(c)}</Txt>
          </Pressable>
        ))}

        <View style={{ gap: 10 }}>
          <View style={styles.sectionHead}>
            <Txt variant="label">Your circles</Txt>
          </View>
          {data && data.mine.length === 0 ? (
            <Card>
              <Txt variant="small" color={Colors.inkSoft}>
                Start a private circle for your family, small group or church, and share the link. Members pray each night and can leave words of encouragement.
              </Txt>
            </Card>
          ) : null}
          {data?.mine.map((c) => <Row key={c.id} c={c} onPress={() => open(c)} tag={c.isOwner ? 'Yours' : undefined} />)}
          <Button
            title="Start a circle"
            kind="secondary"
            small
            onPress={() => router.push(session ? '/circle/new' : { pathname: '/onboarding/account', params: { from: 'circles' } })}
          />
          {!session ? <Txt variant="caption" color={Colors.brown}>You&apos;ll be asked to sign in, so your circle stays safe.</Txt> : null}
        </View>

        {official.length ? (
          <View style={{ gap: 10 }}>
            <Txt variant="label">Pray with everyone</Txt>
            {official.map((c) => <Row key={c.id} c={c} onPress={() => open(c)} tag={praying.has(c.id) ? 'Praying' : undefined} />)}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ c, onPress, tag }: { c: CircleSummary; onPress: () => void; tag?: string }) {
  const line = countLine(c);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${c.title}${tag ? `, ${tag}` : ''}. ${line}`} onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.85 }]}>
      <CircleIcon icon={c.icon} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={{ fontFamily: Fonts.sansBold }} numberOfLines={1}>{c.title}</Txt>
        {line ? <Txt variant="caption" color={Colors.brown}>{line}</Txt> : null}
      </View>
      {tag ? (
        <View style={styles.tag}>
          <Txt variant="caption" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>{tag}</Txt>
        </View>
      ) : null}
      <Txt color={Colors.brown} style={{ fontSize: 20 }}>›</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  inner: { paddingHorizontal: Space.xl, paddingTop: Space.lg, paddingBottom: Space.huge * 3, gap: Space.xl },
  featured: { backgroundColor: Colors.night, borderRadius: 22, padding: 20, gap: 10 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.paper, borderColor: Colors.border, borderWidth: 1, borderRadius: 18, padding: 12, minHeight: 64 },
  tag: { backgroundColor: Colors.selectedBg, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
});
