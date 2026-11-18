import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { CHILD, childNights } from '@/lib/kids';
import { useStore } from '@/lib/store';
import { streakInfo } from '@/lib/streak';

/** On Home, for parents: each child's prayer tonight at a glance. Tap for the full details. */
export function KidsSummary() {
  const { profile } = useStore();
  const kids = profile.family.filter((f) => CHILD.test(f.relation));
  if (!kids.length) return null;
  const rows = kids.map((k) => ({ k, info: streakInfo(childNights(profile, k.name)) }));
  const week = rows.reduce((n, r) => n + r.info.week.filter((w) => w.state === 'lit').length, 0);
  const label = rows.map((r) => `${r.k.name} ${r.info.prayedTonight ? 'prayed tonight' : 'has not prayed yet tonight'}`).join(', ');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Kids' prayers. ${label}. ${week} finished this week. Tap for details`} onPress={() => router.push('/kids-progress' as never)}>
      <Card style={{ gap: 8, paddingVertical: 14 }}>
        <View style={styles.rowBetween}>
          <Txt variant="caption" color={Colors.brown} style={{ fontFamily: Fonts.sansBold }}>KIDS&apos; PRAYERS</Txt>
          <Txt variant="caption" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>🕯 {week} this week ›</Txt>
        </View>
        <View style={styles.chips}>
          {rows.map(({ k, info }) => (
            <View key={k.id} style={[styles.chip, info.prayedTonight && styles.chipDone]}>
              <Txt variant="small" style={{ fontFamily: Fonts.sansBold }} color={info.prayedTonight ? '#2a1a10' : Colors.ink}>
                {info.prayedTonight ? `✓ ${k.name}` : k.name}
              </Txt>
              <Txt variant="caption" color={info.prayedTonight ? '#5b4320' : Colors.brown}>
                {info.prayedTonight ? (info.count >= 2 ? `${info.count} nights in a row` : 'Prayed tonight') : 'Not yet tonight'}
              </Txt>
            </View>
          ))}
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, backgroundColor: Colors.selectedBg, gap: 2 },
  chipDone: { backgroundColor: '#F3DFA8' },
});
