import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, LayoutAnimation, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { CircleCard } from '@/components/circle-card';
import { FamilyCircleCard } from '@/components/family-section';
import { Button, Card, Txt } from '@/components/ui';
import { Colors, Fonts, Space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { listCircles, prayingWith, rememberJoined, setPrayingWith, type CircleSummary } from '@/lib/circles';

/** Ready-made circles shown before "See all". */
const FIRST = 3;

/**
 * Prayer circles. Each circle is one card with one button: Pray plays tonight's prayer right in
 * the card, Open goes to a private circle. Your family comes first, then your own circles, then the
 * circles everyone prays with. One floating button starts a circle or joins one with a code.
 */
export default function Circles() {
  const { session } = useAuth();
  const params = useLocalSearchParams<{ open?: string }>();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<{ official: CircleSummary[]; mine: CircleSummary[] } | null>(null);
  const [praying, setPraying] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<{ id: string; play: boolean } | null>(null);
  const [showAll, setShowAll] = useState(false);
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
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, session?.user.id]),
  );

  // Ready-made circles: this season's first, then the rest.
  const everyone = data ? [...data.official.filter((c) => c.featured), ...data.official.filter((c) => !c.featured)] : [];

  // Opened from a circle tile on Home: unfold that circle, or open it if it is a private one.
  // The param is cleared once used, so a later reload doesn't unfold it again.
  useEffect(() => {
    if (!params.open || !data) return;
    const id = params.open;
    router.setParams({ open: undefined });
    if (data.mine.some((c) => c.id === id && c.kind === 'private')) {
      router.push({ pathname: '/circle/[id]', params: { id } });
      return;
    }
    if (everyone.findIndex((c) => c.id === id) >= FIRST) setShowAll(true);
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen({ id, play: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.open, data]);

  const unfold = (id: string, play: boolean) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen({ id, play });
  };
  const fold = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen(null);
  };

  const toggleBedtime = async (c: CircleSummary) => {
    const on = !praying.has(c.id);
    await setPrayingWith(c, on);
    setPraying((p) => {
      const n = new Set(p);
      if (on) n.add(c.id);
      else n.delete(c.id);
      return n;
    });
  };

  // After someone plays a circle's prayer, mark it prayed here and refresh the counts.
  const prayed = (id: string) => {
    const mark = (list: CircleSummary[]) => list.map((c) => (c.id === id ? { ...c, prayedTonight: true } : c));
    setData((d) => (d ? { official: mark(d.official), mine: mark(d.mine) } : d));
    load();
  };

  const card = (c: CircleSummary) => (
    <CircleCard
      key={c.id}
      c={c}
      open={open?.id === c.id}
      autoPlay={open?.id === c.id && open.play}
      onPray={(play) => unfold(c.id, play)}
      onClose={fold}
      inBedtime={praying.has(c.id)}
      onToggleBedtime={() => toggleBedtime(c)}
      onPrayed={() => prayed(c.id)}
    />
  );

  const shown = showAll ? everyone : everyone.slice(0, FIRST);
  // The floating button sits just above the tab bar. On Android the screen already ends above the
  // tab bar; on iOS it runs under it, so clear the bar (49 pt) and the home indicator too.
  const fabBottom = Platform.OS === 'ios' ? insets.bottom + 49 + 16 : 16;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: Colors.parchment }}>
      <ScrollView
        contentContainerStyle={[styles.inner, { paddingBottom: fabBottom + 52 + 40 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }>
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 4 }}>
            <Txt variant="title" accessibilityRole="header">
              Circles
            </Txt>
            <Txt color={Colors.brown} style={{ fontSize: 16, lineHeight: 22 }}>
              Pray together, every night.
            </Txt>
          </View>
          <Image source={require('@/assets/images/brand-mark.png')} style={styles.mark} accessibilityIgnoresInvertColors accessible={false} />
        </View>

        {/* Joanna Family first: praying for each other across phones */}
        <FamilyCircleCard />

        {!data && !error ? <ActivityIndicator color={Colors.night} style={{ marginTop: 24 }} /> : null}
        {error && !data ? (
          <Card>
            <Txt variant="small" color={Colors.brown}>
              Circles could not load. Check your connection.
            </Txt>
            <Button title="Try again" small kind="secondary" onPress={load} />
          </Card>
        ) : null}

        {data ? (
          <View style={styles.section}>
            <Txt style={styles.sectionTitle} accessibilityRole="header">
              Your circles
            </Txt>
            {data.mine.length === 0 ? (
              <Card>
                <Txt variant="small" color={Colors.inkSoft}>
                  Start a private circle for your small group, church or someone who needs prayer, and share the link. Members pray each night with the circle&apos;s own prayer.
                </Txt>
              </Card>
            ) : (
              data.mine.map(card)
            )}
          </View>
        ) : null}

        {everyone.length ? (
          <View style={styles.section}>
            <Txt style={styles.sectionTitle} accessibilityRole="header">
              Pray with everyone
            </Txt>
            {shown.map(card)}
            {everyone.length > FIRST ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                  setShowAll((s) => !s);
                }}
                style={styles.more}>
                <Txt color={Colors.night} style={{ fontFamily: Fonts.sansBold, fontSize: 15, lineHeight: 20 }}>
                  {showAll ? 'Show fewer' : `See all ${everyone.length} circles ›`}
                </Txt>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      {/* One floating button: start a circle, or join one with a code */}
      <View pointerEvents="box-none" style={[styles.fabWrap, { bottom: fabBottom }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Start a circle"
          accessibilityHint="Start a new circle or join one with an invite code"
          onPress={() => router.push('/circle/start' as never)}
          style={({ pressed }) => [styles.fab, pressed && { opacity: 0.9 }]}>
          <Txt color={Colors.onGold} style={{ fontFamily: Fonts.sansBold, fontSize: 20, lineHeight: 22 }}>
            +
          </Txt>
          <Txt color={Colors.onGold} style={{ fontFamily: Fonts.sansBold, fontSize: 16, lineHeight: 20 }}>
            Start a circle
          </Txt>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  inner: { paddingHorizontal: Space.xl, paddingTop: Space.lg, gap: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8 },
  mark: { width: 88, height: 88 * 0.77 },
  section: { gap: 12 },
  sectionTitle: { fontFamily: Fonts.sansBold, fontSize: 15, lineHeight: 20, color: Colors.inkSoft },
  more: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  fabWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    paddingHorizontal: 26,
    borderRadius: 26,
    backgroundColor: Colors.gold,
    shadowColor: '#2A221C',
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
});
