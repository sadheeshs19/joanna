import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { CircleIcon } from '@/components/circle-bits';
import { Sheen } from '@/components/sheen';
import { Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { listCircles, type CircleSummary } from '@/lib/circles';

/**
 * "Praying together" on Home: how many are praying in the circles right now and today, and the
 * circles as glossy tiles. Tapping a tile opens the Circles tab with that circle unfolded.
 */
export function PrayingTogether() {
  const [circles, setCircles] = useState<CircleSummary[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      listCircles()
        .then((d) => {
          // Seasonal and busiest circles first, then your own.
          const open = [...d.official].sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || (b.now ?? 0) - (a.now ?? 0) || b.tonight - a.tonight);
          setCircles([...open, ...d.mine]);
        })
        .catch(() => setCircles((c) => c ?? []));
    }, []),
  );

  if (!circles?.length) return null;
  const now = circles.reduce((n, c) => n + (c.now ?? 0), 0);
  const today = circles.filter((c) => c.kind === 'official').reduce((n, c) => n + c.tonight, 0);
  const open = (c?: CircleSummary) => router.push({ pathname: '/circles', params: c ? { open: c.id } : {} } as never);

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.head}>
        <Txt variant="subheading">Praying together</Txt>
        <Pressable accessibilityRole="button" onPress={() => open()} hitSlop={8} style={{ minHeight: 36, justifyContent: 'center' }}>
          <Txt variant="small" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>All circles ›</Txt>
        </Pressable>
      </View>
      <View style={styles.liveLine} accessible accessibilityLabel={`${now ? `${now} praying now. ` : ''}${today} prayers in circles today`}>
        {now ? (
          <>
            <View style={styles.dot} />
            <Txt variant="small" color="#A3222B" style={{ fontFamily: Fonts.sansBold }}>{now} praying now</Txt>
            <Txt variant="small" color={Colors.brown}>·</Txt>
          </>
        ) : null}
        <Txt variant="small" color={Colors.brown}>
          {today ? `${today} prayers in circles today` : 'Be one of the first to pray in a circle today'}
        </Txt>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 4, paddingVertical: 6 }} style={{ marginHorizontal: -4 }}>
        {circles.slice(0, 8).map((c, i) => (
          <View key={c.id} style={[styles.lift, i === 0 && { marginLeft: 4 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${c.title}${c.prayedTonight ? ', you prayed today' : ''}. ${c.now ? `${c.now} praying now` : `${c.tonight} prayed today`}`}
              onPress={() => open(c)}
              style={({ pressed }) => [styles.tile, c.featured && styles.tileDark, pressed && { opacity: 0.9 }]}>
              <Sheen dark={c.featured} delay={i * 350} />
              <CircleIcon icon={c.icon} size={30} dark={c.featured} />
              <View style={{ flex: 1, gap: 1 }}>
                <Txt style={{ fontFamily: Fonts.sansBold, fontSize: 13, lineHeight: 17 }} color={c.featured ? Colors.moon : Colors.ink} numberOfLines={1}>
                  {c.title}
                </Txt>
                {c.now ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <View style={styles.dotSmall} />
                    <Txt variant="caption" color={c.featured ? '#FFB4AA' : '#A3222B'} style={{ fontFamily: Fonts.sansBold, fontSize: 11 }}>{c.now} now</Txt>
                  </View>
                ) : (
                  <Txt variant="caption" color={c.featured ? Colors.moonSoft : Colors.brown} style={{ fontSize: 11 }} numberOfLines={1}>
                    {c.prayedTonight ? '✓ You prayed' : c.tonight ? `${c.tonight} today` : 'Be the first'}
                  </Txt>
                )}
              </View>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  liveLine: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: -4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#D93A3A' },
  lift: { borderRadius: 16, backgroundColor: Colors.paper, shadowColor: '#3B2A1A', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  // Small for now: a compact chip with the icon, name and today's count.
  tile: { width: 148, height: 56, borderRadius: 16, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: Colors.paper, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden' },
  tileDark: { backgroundColor: Colors.night, borderColor: Colors.night },
  dotSmall: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#D93A3A' },
});
