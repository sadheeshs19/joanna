import { router, useLocalSearchParams } from 'expo-router';
import { Platform, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { CandleField } from '@/components/candle-field';

import { Button, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { useStore } from '@/lib/store';
import { MILESTONES, MILESTONE_VERSES, streakInfo, type NightState } from '@/lib/streak';

const STORE_LINK =
  Platform.OS === 'android'
    ? 'https://play.google.com/store/apps/details?id=com.joannaprayer.app'
    : 'https://apps.apple.com/app/id6833011607';

/** Your nights of prayer: the week in candles, grace, milestones. Opened from Home, or to celebrate a milestone. */
export default function Streak() {
  const { profile } = useStore();
  const { celebrate } = useLocalSearchParams<{ celebrate?: string }>();
  const info = streakInfo(profile.prayedNights);
  const milestone = celebrate ? Number(celebrate) : 0;
  const verse = milestone ? MILESTONE_VERSES[milestone] : null;
  const next = MILESTONES.find((m) => m > info.count);
  const { width } = useWindowDimensions();
  // one candle for each night up to the next milestone (past 100, the field grows in fifties)
  const fieldSize = milestone || next || Math.ceil((info.count + 1) / 50) * 50;

  const share = () =>
    Share.share({
      message: `I've prayed ${info.count} nights in a row with Joanna 🕯 A bedtime prayer with my family's names in it, every night. ${STORE_LINK}`,
    }).catch(() => {});

  return (
    <ScrollView style={{ backgroundColor: Colors.night }} contentContainerStyle={styles.inner}>
      {verse ? (
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Txt color={Colors.moonSoft} style={styles.kicker}>A MILESTONE</Txt>
          <Text style={styles.big}>{milestone} nights with God</Text>
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Text style={styles.big}>
            {info.welcomeBack ? 'Welcome back' : `${info.count} ${info.count === 1 ? 'night' : 'nights'}`}
          </Text>
          <Txt color={Colors.moonSoft} style={{ fontSize: 16, textAlign: 'center' }}>
            {info.welcomeBack
              ? 'Every night is a new start. Light a candle tonight.'
              : info.count === 0
                ? 'Pray tonight to light your first candle.'
                : info.prayedTonight
                  ? 'of prayer in a row. Sleep in peace.'
                  : 'of prayer in a row. Pray tonight to keep it lit.'}
          </Txt>
        </View>
      )}

      {/* a field of candles: one lights for every night in a row */}
      <View style={{ alignItems: 'center', gap: 10 }}>
        <CandleField size={fieldSize} lit={Math.min(info.count, fieldSize)} width={width - 48} lightLast={info.prayedTonight} />
        <Txt color={Colors.moonSoft} style={{ fontSize: 14, textAlign: 'center' }}>
          {milestone
            ? `Every candle lit, ${milestone} nights in a row`
            : `${Math.min(info.count, fieldSize)} of ${fieldSize} candles lit · ${fieldSize - info.count} more to ${fieldSize} nights`}
        </Txt>
      </View>

      {/* the last seven nights, as candles */}
      <View style={styles.week} accessibilityLabel={`Last seven nights: ${info.week.filter((w) => w.state === 'lit').length} prayed`}>
        {info.week.map((w) => (
          <View key={w.key} style={{ alignItems: 'center', gap: 8, flex: 1 }}>
            <Candle state={w.state} />
            <Txt color={w.state === 'tonight' ? Colors.moon : Colors.moonSoft} style={{ fontSize: 14, fontFamily: w.state === 'tonight' ? Fonts.sansBold : Fonts.sans }}>
              {w.state === 'tonight' ? 'Tonight' : w.label}
            </Txt>
          </View>
        ))}
      </View>

      {verse ? (
        <View style={styles.verse}>
          <Text style={styles.verseText}>“{verse.text}”</Text>
          <Txt color={Colors.moonSoft} style={{ fontSize: 14 }}>{verse.ref} (KJV)</Txt>
        </View>
      ) : null}

      <View style={styles.stats}>
        <Stat n={info.best} label="Best streak" />
        <Stat n={info.total} label="Nights prayed" />
        <Stat n={next ?? info.count} label={next ? 'Next milestone' : 'Every night'} />
      </View>

      <View style={styles.grace}>
        <Txt color={Colors.moon} style={{ fontFamily: Fonts.sansBold, fontSize: 16 }}>Covered by grace</Txt>
        <Txt color={Colors.moonSoft} style={{ fontSize: 15, lineHeight: 22 }}>
          Life happens. One missed night in any week is forgiven, and your candle stays lit.{info.graceUsed ? ' Grace covered a night this week.' : ''}
        </Txt>
      </View>

      {/* milestones reached */}
      <View style={styles.badges}>
        {MILESTONES.map((m) => {
          const got = info.best >= m;
          return (
            <View key={m} style={[styles.badge, got ? styles.badgeOn : null]} accessibilityLabel={`${m} nights${got ? ', reached' : ''}`}>
              <Txt color={got ? Colors.night : Colors.moonSoft} style={{ fontFamily: Fonts.sansBold, fontSize: 15 }}>{m}</Txt>
            </View>
          );
        })}
      </View>

      <View style={{ gap: 10 }}>
        {info.count >= 3 ? <Button title="Share my streak" kind="light" onPress={share} /> : null}
        <Button title="Close" kind="ghostLight" onPress={() => router.back()} />
      </View>
    </ScrollView>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1, gap: 2 }}>
      <Text style={styles.statN}>{n}</Text>
      <Txt color={Colors.moonSoft} style={{ fontSize: 13, textAlign: 'center' }}>{label}</Txt>
    </View>
  );
}

/** A small candle: lit, kept lit by grace, waiting for tonight, or unlit. */
function Candle({ state }: { state: NightState }) {
  const lit = state === 'lit' || state === 'grace';
  return (
    <View style={{ alignItems: 'center', height: 64, justifyContent: 'flex-end' }}>
      {lit ? (
        <>
          <View style={styles.flameWrap}>
            <View style={[styles.flame, state === 'grace' && { backgroundColor: '#D8C08A' }]} />
          </View>
          <View style={styles.wickLit} />
        </>
      ) : (
        <View style={styles.wick} />
      )}
      <View
        style={[
          styles.body,
          state === 'missed' && { opacity: 0.35 },
          state === 'tonight' && { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.moonSoft },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { padding: 24, paddingTop: 28, paddingBottom: 48, gap: 24 },
  kicker: { fontFamily: Fonts.sansBold, letterSpacing: 1.2, fontSize: 13 },
  big: { fontFamily: Fonts.serifMedium, fontSize: 34, lineHeight: 42, color: Colors.moon, textAlign: 'center' },
  week: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  // a teardrop: a rotated square with one sharp corner, stretched tall
  flameWrap: { transform: [{ scaleY: 1.5 }], marginBottom: 5, shadowColor: '#F4B860', shadowOpacity: 0.9, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
  flame: { width: 9, height: 9, backgroundColor: '#F4B860', borderTopLeftRadius: 9, borderBottomLeftRadius: 9, borderBottomRightRadius: 9, transform: [{ rotate: '45deg' }] },
  wickLit: { width: 2, height: 4, backgroundColor: '#3B2A1A' },
  wick: { width: 2, height: 6, backgroundColor: Colors.moonSoft, marginBottom: 2, opacity: 0.6 },
  body: { width: 18, height: 34, borderRadius: 4, backgroundColor: '#F4F1EA' },
  verse: { backgroundColor: Colors.nightRaised, borderRadius: 18, padding: 18, gap: 8 },
  verseText: { fontFamily: Fonts.serif, fontSize: 19, lineHeight: 29, color: Colors.moon },
  stats: { flexDirection: 'row', backgroundColor: Colors.nightRaised, borderRadius: 18, paddingVertical: 16 },
  statN: { fontFamily: Fonts.serifMedium, fontSize: 26, color: Colors.moon },
  grace: { gap: 6, borderRadius: 18, borderWidth: 1, borderColor: Colors.nightBorder, padding: 16 },
  badges: { flexDirection: 'row', justifyContent: 'space-between' },
  badge: { width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, borderColor: Colors.nightBorder, alignItems: 'center', justifyContent: 'center' },
  badgeOn: { backgroundColor: '#E9C46A', borderColor: '#E9C46A' },
});
