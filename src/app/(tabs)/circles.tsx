import { FamilyCircleCard } from '@/components/family-section';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, LayoutAnimation, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CircleIcon, countLine, LivePulseDot } from '@/components/circle-bits';
import { CirclePrayer } from '@/components/circle-prayer';
import { Sheen } from '@/components/sheen';
import { Button, Card, Txt } from '@/components/ui';
import { Colors, Fonts, Space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { circleColor } from '@/lib/circle-colors';
import { listCircles, prayingWith, rememberJoined, setPrayingWith, type CircleSummary } from '@/lib/circles';

/**
 * Prayer circles. Tapping a circle unfolds it in place: its verse, tonight's circle prayer,
 * how many have prayed (and how many are praying right now), and whether you prayed today.
 */
export default function Circles() {
  const { session } = useAuth();
  const params = useLocalSearchParams<{ open?: string }>();
  const [data, setData] = useState<{ official: CircleSummary[]; mine: CircleSummary[] } | null>(null);
  const [praying, setPraying] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const startCircle = () => router.push(session ? '/circle/new' : { pathname: '/onboarding/account', params: { from: 'circles' } });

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

  // Opened from a circle tile on Home: unfold that circle.
  useEffect(() => {
    if (params.open) {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      setOpen(params.open);
    }
  }, [params.open]);

  const toggle = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((o) => (o === id ? null : id));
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

  const featured = data?.official.filter((c) => c.featured) ?? [];
  const official = data?.official.filter((c) => !c.featured) ?? [];

  const row = (c: CircleSummary, opts: { tag?: string; dark?: boolean } = {}, i = 0) => (
    <CircleRow
      key={c.id}
      c={c}
      open={open === c.id}
      onToggle={() => toggle(c.id)}
      tag={opts.tag}
      dark={opts.dark}
      inBedtime={praying.has(c.id)}
      onToggleBedtime={() => toggleBedtime(c)}
      onPrayed={() => prayed(c.id)}
      index={i}
    />
  );

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: Colors.parchment }}>
      <ScrollView
        contentContainerStyle={styles.inner}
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
        <View style={{ paddingTop: 8, gap: 4 }}>
          <Txt variant="title">Prayer circles</Txt>
          <Txt color={Colors.brown} style={big.body}>Pray together with others. Tap a circle to hear tonight&apos;s prayer.</Txt>
        </View>

        {/* Joanna Family first: praying for each other across phones */}
        <FamilyCircleCard />

        {/* Start your own circle, or join one with the code a friend sent */}
        <View style={{ gap: 8 }}>
          <Button title="＋ Start a circle" small onPress={startCircle} />
          <Pressable accessibilityRole="button" onPress={() => router.push('/circle/code' as never)} hitSlop={8} style={styles.codeLink}>
            <Txt color={Colors.night} style={[big.body, { fontFamily: Fonts.sansBold }]}>🎟  Have an invite code?</Txt>
          </Pressable>
          {!session ? <Txt variant="caption" color={Colors.brown} style={{ textAlign: 'center' }}>Starting or joining a private circle asks you to sign in, so circles stay safe.</Txt> : null}
        </View>

        {!data && !error ? <ActivityIndicator color={Colors.night} style={{ marginTop: 40 }} /> : null}
        {error && !data ? (
          <Card>
            <Txt variant="small" color={Colors.brown}>Circles could not load. Check your connection.</Txt>
            <Button title="Try again" small kind="secondary" onPress={load} />
          </Card>
        ) : null}

        {featured.map((c) => row(c, { dark: true }))}

        {official.length ? (
          <View style={{ gap: 10 }}>
            <Txt variant="label" style={big.meta}>Pray with everyone</Txt>
            {official.map((c, i) => row(c, { tag: praying.has(c.id) ? 'Bedtime' : undefined }, i + 1))}
          </View>
        ) : null}

        <View style={{ gap: 10 }}>
          <Txt variant="label" style={big.meta}>Your circles</Txt>
          {data && data.mine.length === 0 ? (
            <Card>
              <Txt variant="small" color={Colors.inkSoft}>
                Start a private circle for your small group, church or someone who needs prayer, and share the link. Members pray each night with the circle&apos;s own prayer.
              </Txt>
            </Card>
          ) : null}
          {data?.mine.map((c, i) => row(c, { tag: c.isOwner ? 'Yours' : undefined }, i + 1))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function LiveDot({ n, light }: { n: number; light?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <LivePulseDot />
      <Txt color={light ? '#FFB4AA' : '#A3222B'} style={[big.meta, { fontFamily: Fonts.sansBold }]}>
        {n} praying now
      </Txt>
    </View>
  );
}

function CircleRow({
  c,
  open,
  onToggle,
  tag,
  dark,
  inBedtime,
  onToggleBedtime,
  onPrayed,
  index = 0,
}: {
  index?: number;
  c: CircleSummary;
  open: boolean;
  onToggle: () => void;
  tag?: string;
  dark?: boolean;
  inBedtime: boolean;
  onToggleBedtime: () => void;
  onPrayed: () => void;
}) {
  // While you are playing the prayer, the live count comes straight from the server's answer.
  const [liveNow, setLiveNow] = useState(0);
  const now = Math.max(c.now ?? 0, liveNow);
  const line = countLine(c);
  const fg = dark ? Colors.moon : Colors.ink;
  const soft = dark ? Colors.moonSoft : Colors.brown;
  const isPrivate = c.kind === 'private';
  const tint = circleColor(c);

  return (
    <View style={[styles.lift, dark && { borderRadius: 22 }]}>
    <View style={[styles.row, !dark && { backgroundColor: tint.bg, borderColor: open ? tint.icon : Colors.border }, dark && styles.rowDark]}>
      {/* the light passes down the list one card after another */}
      <Sheen dark={dark} delay={index * 450} />
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${c.title}${c.prayedTonight ? ', you prayed today' : ''}. ${now ? `${now} praying now. ` : ''}${line}`}
        onPress={onToggle}
        style={styles.rowHead}>
        <CircleIcon icon={c.icon} size={54} dark={dark} live={now > 0} color={tint} />
        <View style={{ flex: 1, gap: 3 }}>
          {dark ? (
            <Txt color={Colors.moonSoft} style={[big.meta, { fontFamily: Fonts.sansBold, letterSpacing: 0.6 }]}>THIS SEASON</Txt>
          ) : null}
          <Txt style={[big.title, { fontFamily: Fonts.sansBold }]} color={dark ? fg : tint.text} numberOfLines={2}>
            {c.title}
          </Txt>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            {now ? <LiveDot n={now} light={dark} /> : null}
            {line ? <Txt color={soft} style={big.meta}>{now ? `· ${line}` : line}</Txt> : null}
          </View>
        </View>
        {c.prayedTonight ? (
          <View style={[styles.tag, styles.tagDone]}>
            <Txt color={Colors.moon} style={[big.tag, { fontFamily: Fonts.sansBold }]}>✓ Prayed</Txt>
          </View>
        ) : tag ? (
          <View style={styles.tag}>
            <Txt color={Colors.night} style={[big.tag, { fontFamily: Fonts.sansBold }]}>{tag}</Txt>
          </View>
        ) : null}
        <Txt color={soft} style={{ fontSize: 26, lineHeight: 30, transform: [{ rotate: open ? '90deg' : '0deg' }] }}>›</Txt>
      </Pressable>

      {open ? (
        <View style={styles.body}>
          {c.description ? <Txt color={dark ? Colors.moonMuted : Colors.inkSoft} style={big.body}>{c.description}</Txt> : null}

          {c.verse ? (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Share this verse"
              onPress={() => router.push({ pathname: '/share-verse', params: { text: c.verse!.text, ref: c.verse!.ref } })}
              style={[styles.verse, dark && styles.verseDark]}>
              <Txt style={{ fontFamily: Fonts.serif, fontSize: 18, lineHeight: 27 }} color={fg}>
                &ldquo;{c.verse.text}&rdquo;
              </Txt>
              <Txt color={soft} style={big.meta}>{c.verse.ref} (KJV) · Share</Txt>
            </Pressable>
          ) : null}

          {c.prayedTonight ? (
            <View style={styles.done}>
              <Txt style={[big.body, { fontFamily: Fonts.sansBold }]}>✓ You prayed with this circle today</Txt>
              <Txt color={Colors.brown} style={big.meta}>You can listen again any time tonight.</Txt>
            </View>
          ) : null}

          <CirclePrayer circleId={c.id} title={c.title} onPrayed={onPrayed} onLive={setLiveNow} />

          <Txt color={soft} style={[big.meta, { textAlign: 'center' }]}>
            {[c.tonight ? `${c.tonight} prayed today` : null, c.week ? `${c.week} this week` : null].filter(Boolean).join(' · ') || 'Be the first to pray with this circle today'}
          </Txt>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            {isPrivate ? (
              <Button
                title="Open circle ›"
                kind={dark ? 'ghostLight' : 'secondary'}
                onPress={() => router.push({ pathname: '/circle/[id]', params: { id: c.id } })}
                style={{ flex: 1 }}
              />
            ) : (
              <Button
                title={inBedtime ? 'In my bedtime prayer ✓' : 'Add to my bedtime prayer'}
                kind={dark ? 'ghostLight' : 'secondary'}
                onPress={onToggleBedtime}
                style={{ flex: 1 }}
              />
            )}
          </View>
        </View>
      ) : null}
    </View>
    </View>
  );
}

// Larger text on the circle cards so they're easy to read for older eyes.
const big = StyleSheet.create({
  title: { fontSize: 18, lineHeight: 24 },
  meta: { fontSize: 14, lineHeight: 20 },
  body: { fontSize: 16, lineHeight: 24 },
  tag: { fontSize: 13, lineHeight: 17 },
});

const styles = StyleSheet.create({
  codeLink: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  inner: { paddingHorizontal: Space.xl, paddingTop: Space.lg, paddingBottom: Space.huge * 3, gap: Space.xl },
  // A soft shadow so the glossy cards lift off the page (on an outer view, since the card clips).
  lift: { borderRadius: 18, backgroundColor: Colors.paper, shadowColor: '#3B2A1A', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  row: { backgroundColor: Colors.paper, borderColor: Colors.border, borderWidth: 1, borderRadius: 18, overflow: 'hidden' },
  rowDark: { backgroundColor: Colors.night, borderColor: Colors.night, borderRadius: 22 },
  rowOpen: { borderColor: Colors.borderStrong },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 16, paddingHorizontal: 14, minHeight: 84 },
  body: { paddingHorizontal: 16, paddingBottom: 18, gap: 14 },
  verse: { backgroundColor: Colors.parchment, borderRadius: 14, padding: 14, gap: 6 },
  verseDark: { backgroundColor: Colors.nightRaised },
  done: { backgroundColor: Colors.selectedBg, borderRadius: 12, padding: 12, gap: 4 },
  tag: { backgroundColor: Colors.selectedBg, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  tagDone: { backgroundColor: '#3E7D5A' },
});
