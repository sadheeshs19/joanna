import { router, useLocalSearchParams } from 'expo-router';
import { Image, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { CandleTable } from '@/components/candle-table';
import { Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { nightKey, nightNow } from '@/lib/api';
import { useStore } from '@/lib/store';
import { MILESTONES, MILESTONE_VERSES, streakInfo, type NightState } from '@/lib/streak';

const LIT = require('@/assets/images/streak/streak-candle-lit.png');
const UNLIT = require('@/assets/images/streak/streak-candle-unlit.png');
const MARK = require('@/assets/images/brand-mark.png');

// the dark card used across Joanna (Circles' family card, the player)
const CARD_DARK = '#2B231D';

const STORE_LINK =
  Platform.OS === 'android'
    ? 'https://play.google.com/store/apps/details?id=com.joannaprayer.app'
    : 'https://apps.apple.com/app/id6833011607';

function demoNights(n: number) {
  const now = nightNow();
  return Array.from({ length: n }, (_, i) => nightKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 21))).reverse();
}

/** Your nights of prayer: the week in candles, grace, milestones. Opened from Home, or to celebrate a milestone. */
export default function Streak() {
  const { profile } = useStore();
  const { celebrate, demo } = useLocalSearchParams<{ celebrate?: string; demo?: string }>();
  // testing: "See the streak page with N nights" in Settings shows N nights in a row, without saving anything
  const nights = demo ? demoNights(Number(demo)) : profile.prayedNights;
  const info = streakInfo(nights);
  const milestone = celebrate ? Number(celebrate) : 0;
  const verse = milestone ? MILESTONE_VERSES[milestone] : null;
  const next = MILESTONES.find((m) => m > info.count);
  const { width } = useWindowDimensions();
  const cardW = width - 40;

  const share = () =>
    Share.share({
      message: `I've prayed ${milestone || info.count} nights in a row with Joanna 🕯 A bedtime prayer with my family's names in it, every night. ${STORE_LINK}`,
    }).catch(() => {});

  const close = () => router.back();
  const pray = () => router.replace({ pathname: '/player', params: { kind: 'night' } });

  // A milestone reached: the candles on the table, all lit, and a verse.
  if (verse) {
    const nextAfter = MILESTONES.find((m) => m > milestone);
    return (
      <ScrollView style={{ backgroundColor: Colors.parchment }} contentContainerStyle={styles.inner}>
        <View style={[styles.hero, { padding: 0, paddingTop: 0, overflow: 'hidden' }]}>
          <CandleTable size={milestone} lit={milestone} width={cardW} lightLast={false} />
          <View style={{ alignItems: 'center', gap: 6, paddingHorizontal: 22, paddingBottom: 24 }}>
            <Txt color={Colors.goldOnDark} style={styles.kicker}>A MILESTONE</Txt>
            <Text style={[styles.title, { color: Colors.moon, textAlign: 'center' }]} accessibilityRole="header">
              {milestone} nights with God
            </Text>
            <Txt color={Colors.moonSoft} style={{ fontSize: 15, lineHeight: 21, textAlign: 'center' }}>
              Every candle lit, {milestone} nights in a row.
            </Txt>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.verseText}>“{verse.text}”</Text>
          <Txt color={Colors.goldInk} style={{ fontFamily: Fonts.sansBold, fontSize: 14 }}>
            {verse.ref} (KJV)
          </Txt>
        </View>

        {nextAfter ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 }}>
            <Image source={MARK} style={{ width: 44, height: 34 }} accessible={false} />
            <Txt color={Colors.inkSoft} style={{ flex: 1, fontSize: 15, lineHeight: 21 }}>
              Next milestone: {nextAfter} nights. Keep going, one night at a time.
            </Txt>
          </View>
        ) : null}

        <View style={{ gap: 10 }}>
          <Pill title="Share this milestone" gold onPress={share} />
          <Pill title="Close" onPress={close} />
        </View>
      </ScrollView>
    );
  }

  const toNext = next ? next - info.count : 0;
  const prevStep = [...MILESTONES].reverse().find((m) => m <= info.count) ?? 0;
  const progress = next ? (info.count - prevStep) / (next - prevStep) : 1;

  return (
    <ScrollView style={{ backgroundColor: Colors.parchment }} contentContainerStyle={styles.inner}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={styles.title} accessibilityRole="header">
            Your streak
          </Text>
          <Txt color={Colors.brown} style={{ fontSize: 16, lineHeight: 22 }}>
            A candle for every night of prayer.
          </Txt>
        </View>
        <Pressable accessibilityRole="button" onPress={close} style={styles.closePill}>
          <Txt color={Colors.night} style={{ fontFamily: Fonts.sansBold, fontSize: 15 }}>
            Close
          </Txt>
        </Pressable>
      </View>

      <View style={styles.hero}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <View style={{ gap: 2 }}>
            <Txt color={Colors.goldOnDark} style={styles.kicker}>
              {info.welcomeBack ? 'WELCOME BACK' : 'NIGHTS IN A ROW'}
            </Txt>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={styles.count}>{info.count}</Text>
              <Text style={styles.countUnit}>{info.count === 1 ? 'night' : 'nights'}</Text>
            </View>
          </View>
          <Image source={MARK} style={{ width: 70, height: 54, marginBottom: 6 }} accessible={false} />
        </View>
        <Txt color={Colors.moonSoft} style={{ fontSize: 15, lineHeight: 21 }}>
          {info.welcomeBack
            ? 'Every night is a new start. Light a candle tonight.'
            : info.count === 0
              ? 'Pray tonight to light your first candle.'
              : info.prayedTonight
                ? 'Your candle is lit tonight. Sleep in peace.'
                : 'Pray tonight to keep your candle lit.'}
        </Txt>

        {/* the last seven nights, as candles */}
        <View style={styles.week} accessibilityLabel={`Last seven nights: ${info.week.filter((w) => w.state === 'lit').length} prayed`}>
          {info.week.map((w) => (
            <View key={w.key} style={{ flex: 1, alignItems: 'center', gap: 8 }}>
              <WeekCandle state={w.state} />
              <Txt
                color={w.state === 'tonight' ? Colors.goldOnDark : Colors.moonSoft}
                style={{ fontSize: w.state === 'tonight' ? 12 : 13, fontFamily: w.state === 'tonight' ? Fonts.sansBold : Fonts.sans }}>
                {w.state === 'tonight' ? 'Tonight' : w.label}
              </Txt>
            </View>
          ))}
        </View>

        {next ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Txt color={Colors.moon} style={{ fontFamily: Fonts.sansBold, fontSize: 14 }}>
                {toNext} more {toNext === 1 ? 'night' : 'nights'} to {next}
              </Txt>
              <Txt color={Colors.moonSoft} style={{ fontSize: 14 }}>
                {info.count} of {next}
              </Txt>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.max(4, Math.round(progress * 100))}%` }]} />
            </View>
          </View>
        ) : null}

        {!info.prayedTonight ? <Pill title="Pray tonight" gold onPress={pray} /> : null}
      </View>

      <View style={[styles.card, { flexDirection: 'row', paddingHorizontal: 8 }]}>
        <Stat n={info.best} label="Best streak" />
        <Stat n={info.total} label="Nights prayed" divided />
        <Stat n={next ?? info.count} label={next ? 'Next milestone' : 'Every night'} />
      </View>

      <View style={styles.card}>
        <Txt color={Colors.inkSoft} style={{ fontFamily: Fonts.sansBold, fontSize: 15 }}>
          Milestones
        </Txt>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {MILESTONES.map((m) => {
            const got = info.best >= m;
            const isNext = !got && m === next;
            return (
              <View key={m} style={{ alignItems: 'center', gap: 4 }} accessibilityLabel={`${m} nights${got ? ', reached' : isNext ? ', next' : ''}`}>
                <View style={[styles.badge, got ? styles.badgeOn : isNext ? styles.badgeNext : null]}>
                  <Txt color={got ? Colors.onGold : isNext ? Colors.goldInk : Colors.brown} style={{ fontFamily: Fonts.sansBold, fontSize: 14 }}>
                    {m}
                  </Txt>
                </View>
                <Txt color={Colors.brown} style={{ fontSize: 11, lineHeight: 14 }}>
                  {got ? 'Reached' : isNext ? 'Next' : ' '}
                </Txt>
              </View>
            );
          })}
        </View>
      </View>

      <View style={[styles.card, { flexDirection: 'row', gap: 14, alignItems: 'flex-start' }]}>
        <View style={styles.shield}>
          <Text style={{ color: Colors.goldInk, fontSize: 18 }}>✦</Text>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt style={{ fontFamily: Fonts.sansBold, fontSize: 16 }}>Covered by grace</Txt>
          <Txt color={Colors.inkSoft} style={{ fontSize: 15, lineHeight: 22 }}>
            Life happens. One missed night in any week is forgiven, and your candle stays lit.
            {info.graceUsed ? ' Grace covered a night this week.' : ''}
          </Txt>
        </View>
      </View>

      {info.count >= 3 ? <Pill title="Share my streak" onPress={share} /> : null}
    </ScrollView>
  );
}

function Pill({ title, gold, onPress }: { title: string; gold?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.pill, gold ? styles.pillGold : styles.pillOutline, pressed && { opacity: 0.85 }]}>
      <Txt color={gold ? Colors.onGold : Colors.night} style={{ fontFamily: Fonts.sansBold, fontSize: 16 }}>
        {title}
      </Txt>
    </Pressable>
  );
}

function Stat({ n, label, divided }: { n: number; label: string; divided?: boolean }) {
  return (
    <View style={[{ alignItems: 'center', flex: 1, gap: 2 }, divided && { borderLeftWidth: 1, borderRightWidth: 1, borderColor: Colors.border }]}>
      <Text style={styles.statN}>{n}</Text>
      <Txt color={Colors.brown} style={{ fontSize: 13, textAlign: 'center' }}>
        {label}
      </Txt>
    </View>
  );
}

/** One night of the week: a lit candle (prayed, or kept lit by grace), tonight still to come, or missed. */
function WeekCandle({ state }: { state: NightState }) {
  const lit = state === 'lit' || state === 'grace';
  return (
    <Image
      source={lit ? LIT : UNLIT}
      resizeMode="contain"
      style={{ width: 24, height: 60, opacity: state === 'missed' ? 0.4 : state === 'grace' ? 0.85 : 1 }}
      accessible={false}
    />
  );
}

const styles = StyleSheet.create({
  inner: { paddingHorizontal: 20, paddingTop: 28, paddingBottom: 48, gap: 20 },
  title: { fontFamily: Fonts.serifMedium, fontSize: 30, lineHeight: 38, color: Colors.ink },
  kicker: { fontFamily: Fonts.sansBold, letterSpacing: 0.8, fontSize: 12, lineHeight: 16 },
  hero: {
    backgroundColor: CARD_DARK,
    borderRadius: 22,
    padding: 18,
    paddingTop: 22,
    gap: 18,
    shadowColor: '#2A221C',
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  count: { fontFamily: Fonts.serifMedium, fontSize: 56, lineHeight: 62, color: Colors.moon },
  countUnit: { fontFamily: Fonts.serif, fontSize: 22, lineHeight: 28, color: Colors.moon },
  week: { flexDirection: 'row', paddingTop: 6 },
  track: { height: 8, borderRadius: 4, backgroundColor: Colors.nightRaised, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: Colors.gold },
  card: { backgroundColor: Colors.paper, borderWidth: 1, borderColor: Colors.border, borderRadius: 20, padding: 16, gap: 12 },
  statN: { fontFamily: Fonts.serifMedium, fontSize: 26, lineHeight: 32, color: Colors.ink },
  badge: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: Colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  badgeOn: { backgroundColor: Colors.gold, borderColor: Colors.gold },
  badgeNext: { borderWidth: 2, borderColor: Colors.gold },
  shield: { width: 40, height: 40, borderRadius: 20, backgroundColor: Colors.selectedBg, alignItems: 'center', justifyContent: 'center' },
  verseText: { fontFamily: Fonts.serifItalic, fontSize: 18, lineHeight: 27, color: Colors.ink },
  pill: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  pillGold: { backgroundColor: Colors.goldLight },
  pillOutline: { borderWidth: 1, borderColor: Colors.borderStrong },
  closePill: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.paper,
    justifyContent: 'center',
  },
});
