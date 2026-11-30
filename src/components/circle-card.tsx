import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { CircleIcon, LivePulseDot } from '@/components/circle-bits';
import { CirclePrayer } from '@/components/circle-prayer';
import { Button, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { adventStartsIn, adventTonight } from '@/lib/advent';
import { circleColor } from '@/lib/circle-colors';
import type { CircleSummary } from '@/lib/circles';

/** The warm candle colour for "praying now" on the Circles tab. */
export const EMBER = '#C9772B';

/** One line on what is happening in a circle tonight. */
export function happeningLine(c: CircleSummary) {
  if (c.slug === '24-nights') {
    const n = adventTonight();
    if (n) return `Night ${n.night} · ${n.theme}`;
    const s = adventStartsIn();
    if (s === 1) return 'Starts tomorrow night, 1 December';
    if (s) return `Starts in ${s} nights, on 1 December`;
  }
  return c.description;
}

/** "9 praying now", "You prayed tonight", or how many prayed today. */
function Status({ c, now }: { c: CircleSummary; now: number }) {
  if (now > 0) {
    return (
      <View style={styles.status}>
        <LivePulseDot color={EMBER} />
        <Txt color={Colors.goldInk} style={[styles.meta, { fontFamily: Fonts.sansBold }]}>{now} praying now</Txt>
      </View>
    );
  }
  if (c.prayedTonight) {
    return <Txt color={Colors.answeredInk} style={[styles.meta, { fontFamily: Fonts.sansBold }]}>✓ You prayed tonight</Txt>;
  }
  const line = c.tonight ? `${c.tonight} prayed today` : c.week ? `${c.week} prayed this week` : c.kind === 'official' ? 'Be the first today' : '';
  return line ? <Txt color={Colors.brown} style={styles.meta}>{line}</Txt> : <View />;
}

/**
 * A circle on the Circles tab: its name, what is happening tonight, and one button.
 * Private circles open their own page. Ready-made circles play tonight's prayer right in the card,
 * with the verse and "Add to my bedtime prayer" underneath.
 */
export function CircleCard({
  c,
  open,
  autoPlay,
  onPray,
  onClose,
  inBedtime,
  onToggleBedtime,
  onPrayed,
}: {
  c: CircleSummary;
  /** The card is unfolded, showing the prayer player. */
  open: boolean;
  /** Start playing as soon as the card unfolds (the Pray button was pressed). */
  autoPlay: boolean;
  /** Unfold the card; `play` when the Pray button was pressed. */
  onPray: (play: boolean) => void;
  onClose: () => void;
  inBedtime: boolean;
  onToggleBedtime: () => void;
  onPrayed: () => void;
}) {
  // While you are playing the prayer, the live count comes straight from the server's answer.
  const [liveNow, setLiveNow] = useState(0);
  const now = Math.max(c.now ?? 0, liveNow);
  const tint = circleColor(c);
  const isPrivate = c.kind === 'private';
  const line = happeningLine(c);

  const openPrivate = () => router.push({ pathname: '/circle/[id]', params: { id: c.id } });
  const tapCard = () => (isPrivate ? openPrivate() : open ? onClose() : onPray(false));

  return (
    <View style={[styles.card, open && { borderColor: Colors.borderStrong }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={isPrivate ? undefined : { expanded: open }}
        accessibilityLabel={`${c.title}. ${line ?? ''}${now ? `. ${now} praying now` : ''}${c.prayedTonight ? '. You prayed tonight' : ''}`}
        accessibilityHint={isPrivate ? 'Opens the circle' : open ? 'Folds the card' : 'Shows tonight’s prayer and verse'}
        onPress={tapCard}
        style={styles.head}>
        <CircleIcon icon={c.icon} size={48} live={now > 0} color={tint} haloColor={EMBER} />
        <View style={{ flex: 1, gap: 3 }}>
          {c.featured ? (
            <Txt color={Colors.goldInk} style={styles.kicker}>
              THIS SEASON
            </Txt>
          ) : null}
          <Txt style={styles.title} numberOfLines={2}>
            {c.title}
          </Txt>
          {isPrivate ? (
            <Txt color={Colors.brown} style={styles.meta}>
              {c.members} {c.members === 1 ? 'member' : 'members'}
              {c.isOwner ? ' · Yours' : ''}
            </Txt>
          ) : null}
          {line ? (
            <Txt color={Colors.inkSoft} style={styles.line} numberOfLines={open ? undefined : 2}>
              {!isPrivate ? <Txt color={Colors.goldInk} style={[styles.line, { fontFamily: Fonts.sansBold }]}>Tonight · </Txt> : null}
              {line}
            </Txt>
          ) : null}
        </View>
      </Pressable>

      {open && !isPrivate ? (
        <View style={{ gap: 14 }}>
          {c.verse ? (
            <Pressable
              accessibilityRole="button"
              accessibilityHint="Share this verse"
              onPress={() => router.push({ pathname: '/share-verse', params: { text: c.verse!.text, ref: c.verse!.ref } })}
              style={styles.verse}>
              <Txt style={{ fontFamily: Fonts.serif, fontSize: 18, lineHeight: 27 }}>&ldquo;{c.verse.text}&rdquo;</Txt>
              <Txt color={Colors.brown} style={styles.meta}>{c.verse.ref} (KJV) · Share</Txt>
            </Pressable>
          ) : null}

          <CirclePrayer circleId={c.id} title={c.title} onPrayed={onPrayed} onLive={setLiveNow} autoStart={autoPlay} />

          <View style={styles.foot}>
            <Status c={c} now={now} />
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8} style={styles.link}>
              <Txt color={Colors.night} style={[styles.meta, { fontFamily: Fonts.sansBold }]}>Close</Txt>
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: inBedtime }}
            onPress={onToggleBedtime}
            style={[styles.bedtime, inBedtime && styles.bedtimeOn]}>
            <Txt color={Colors.night} style={[styles.meta, { fontFamily: Fonts.sansBold }]}>
              {inBedtime ? '✓ In my bedtime prayer' : 'Add to my bedtime prayer'}
            </Txt>
          </Pressable>
        </View>
      ) : (
        <View style={styles.foot}>
          <Status c={c} now={now} />
          {isPrivate ? (
            <Button title="Open" small onPress={openPrivate} accessibilityLabel={`Open ${c.title}`} style={styles.button} />
          ) : (
            <Button
              title={c.prayedTonight ? 'Listen again' : 'Pray'}
              kind={c.prayedTonight ? 'secondary' : 'primary'}
              small
              icon={c.prayedTonight ? undefined : <Txt color={Colors.moon} style={{ fontSize: 12, lineHeight: 16 }}>▶</Txt>}
              onPress={() => onPray(true)}
              accessibilityLabel={`${c.prayedTonight ? 'Listen again to' : 'Pray'} tonight’s prayer for ${c.title}`}
              style={styles.button}
            />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.paper,
    borderColor: Colors.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    gap: 14,
    shadowColor: '#2A221C',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.6 },
  title: { fontFamily: Fonts.sansBold, fontSize: 18, lineHeight: 24 },
  meta: { fontSize: 14, lineHeight: 20 },
  line: { fontSize: 15, lineHeight: 21 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  button: { paddingHorizontal: 22 },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  verse: { backgroundColor: Colors.parchment, borderRadius: 14, padding: 14, gap: 6 },
  bedtime: { minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: Colors.borderStrong, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  bedtimeOn: { backgroundColor: Colors.selectedBg, borderColor: Colors.selectedBg },
});
