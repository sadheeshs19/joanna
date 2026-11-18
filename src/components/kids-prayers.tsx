import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { nightKey } from '@/lib/api';
import { CHILD, childNights } from '@/lib/kids';
import { usePurchases } from '@/lib/purchases';
import { useStore } from '@/lib/store';
import { streakInfo, type NightState } from '@/lib/streak';

/** For parents: which nights each child heard their bedtime prayer to the end. */
export function KidsPrayers() {
  const { profile } = useStore();
  const { isPremium } = usePurchases();
  const kids = profile.family.filter((f) => CHILD.test(f.relation));
  if (!kids.length) return null;
  const start = (name: string, relation: string) =>
    isPremium ? router.push({ pathname: '/kids-start', params: { child: name, childRelation: relation } }) : router.push({ pathname: '/onboarding/paywall', params: { from: 'app' } });
  return (
    <View style={{ gap: 10 }}>
      <Txt variant="label">Kids&apos; bedtime prayers</Txt>
      {kids.map((k) => {
        const nights = childNights(profile, k.name);
        const info = streakInfo(nights);
        const month = nightKey().slice(0, 7);
        const thisMonth = nights.filter((n) => n.startsWith(month)).length;
        return (
          <Card key={k.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Txt style={{ fontFamily: Fonts.sansBold, flex: 1 }}>{k.name}</Txt>
              <Txt variant="small" color={info.prayedTonight ? Colors.night : Colors.brown} style={{ fontFamily: Fonts.sansBold }}>
                {info.prayedTonight ? '✓ Prayed tonight' : 'Not yet tonight'}
              </Txt>
            </View>
            <View style={styles.kidWeek} accessibilityLabel={`Last seven nights: ${info.week.filter((w) => w.state === 'lit').length} prayers finished`}>
              {info.week.map((w) => (
                <View key={w.key} style={{ alignItems: 'center', gap: 4, flex: 1 }}>
                  <KidCandle state={w.state} />
                  <Txt variant="caption" color={w.state === 'tonight' ? Colors.night : Colors.brown}>{w.state === 'tonight' ? 'Tonight' : w.label}</Txt>
                </View>
              ))}
            </View>
            <Txt variant="small" color={Colors.inkSoft}>
              {info.count >= 2
                ? `🕯 ${info.count} nights in a row · ${info.total} prayers finished`
                : info.total
                  ? `${info.total} ${info.total === 1 ? 'prayer' : 'prayers'} finished`
                  : `When ${k.name} hears their prayer to the end, a candle lights here.`}
              {info.total ? ` · ${thisMonth} this month` : ''}
            </Txt>
            {info.prayedTonight ? null : <Button title={`Start ${k.name}'s prayer`} small onPress={() => start(k.name, k.relation)} />}
          </Card>
        );
      })}
    </View>
  );
}

function KidCandle({ state }: { state: NightState }) {
  const lit = state === 'lit' || state === 'grace';
  return (
    <View style={{ alignItems: 'center', height: 36, justifyContent: 'flex-end' }}>
      {lit ? <View style={styles.kidFlame} /> : <View style={styles.kidWick} />}
      <View style={[styles.kidBody, state === 'missed' && { opacity: 0.35 }, state === 'tonight' && { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.brown }]} />
    </View>
  );
}


const styles = StyleSheet.create({
  kidWeek: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  kidFlame: { width: 8, height: 12, borderRadius: 6, borderTopLeftRadius: 1, backgroundColor: '#F4B860', transform: [{ rotate: '45deg' }], marginBottom: 3 },
  kidWick: { width: 2, height: 5, backgroundColor: Colors.brown, marginBottom: 2, opacity: 0.6 },
  kidBody: { width: 13, height: 20, borderRadius: 3, backgroundColor: '#E9DFC9' },
});
