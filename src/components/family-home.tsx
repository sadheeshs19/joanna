import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { useFamily } from '@/lib/family';
import { namesLine } from '@/lib/reminders';

/** On Home: who in the family prayed for you tonight, and a new family request. */
export function FamilyHome() {
  const { family } = useFamily();
  if (!family) return null;
  const prayed = family.members.filter((m) => !m.isMe && m.prayedTonight);
  const fresh = family.requests.find((r) => r.status === 'open' && !r.mine && Date.now() - new Date(r.createdAt).getTime() < 36 * 3600_000);
  if (!prayed.length && !fresh) return null;
  const open = () => router.push('/family' as never);
  return (
    <View style={{ gap: 12 }}>
      {prayed.length ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Prayed for you tonight: ${namesLine(prayed.map((m) => m.name))}. Open your family`} onPress={open}>
          <Card style={styles.row}>
            <View style={{ flexDirection: 'row' }}>
              {prayed.slice(0, 3).map((m, i) => (
                <View key={m.id} style={[styles.av, i > 0 && { marginLeft: -10 }]}>
                  <Txt style={{ fontFamily: Fonts.sansBold }} color="#1A1411">{m.name.slice(0, 1).toUpperCase()}</Txt>
                </View>
              ))}
            </View>
            <View style={{ flex: 1 }}>
              <Txt variant="caption" color={Colors.brown} style={{ fontFamily: Fonts.sansBold, letterSpacing: 0.6 }}>PRAYED FOR YOU TONIGHT</Txt>
              <Txt style={styles.names}>{namesLine(prayed.map((m) => m.name))} 🕯</Txt>
            </View>
            <Txt color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>›</Txt>
          </Card>
        </Pressable>
      ) : null}
      {fresh ? (
        <Pressable accessibilityRole="button" onPress={open}>
          <Card style={{ gap: 4 }}>
            <Txt variant="caption" color={Colors.brown} style={{ fontFamily: Fonts.sansBold, letterSpacing: 0.6 }}>FAMILY · NEW</Txt>
            <Txt style={styles.names}>{fresh.authorName} asked the family to pray: {fresh.title}</Txt>
            <Txt variant="small" color={Colors.brown}>It&apos;s in your prayer tonight.</Txt>
          </Card>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  av: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#e6c06c', borderWidth: 2, borderColor: Colors.paper, alignItems: 'center', justifyContent: 'center' },
  names: { fontFamily: Fonts.serifMedium, fontSize: 17, lineHeight: 23, color: Colors.ink },
});
