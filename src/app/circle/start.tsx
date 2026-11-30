import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Txt } from '@/components/ui';
import { Colors, Fonts, Space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';

/** From the Circles tab's floating button: start a new circle, or join one with the code a friend sent. */
export default function StartOrJoin() {
  const { session } = useAuth();
  const start = () => router.replace(session ? '/circle/new' : { pathname: '/onboarding/account', params: { from: 'circles' } });
  const join = () => router.replace('/circle/code' as never);

  return (
    <View style={styles.root}>
      <View style={{ gap: 4 }}>
        <Txt style={styles.title}>Start or join a circle</Txt>
        <Txt variant="small" color={Colors.brown}>A circle prays together each night with its own prayer.</Txt>
      </View>

      <Pressable accessibilityRole="button" onPress={start} style={({ pressed }) => [styles.option, styles.optionDark, pressed && { opacity: 0.9 }]}>
        <View style={[styles.icon, { backgroundColor: Colors.gold }]}>
          <Txt color={Colors.onGold} style={{ fontFamily: Fonts.sansBold, fontSize: 24, lineHeight: 28 }}>+</Txt>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt color={Colors.moon} style={styles.optionTitle}>Start a new circle</Txt>
          <Txt color={Colors.moonSoft} style={styles.optionText}>For your small group, church, or someone who needs prayer. Share the link.</Txt>
        </View>
        <Txt color={Colors.moonSoft} style={styles.chev}>›</Txt>
      </Pressable>

      <Pressable accessibilityRole="button" onPress={join} style={({ pressed }) => [styles.option, pressed && { opacity: 0.9 }]}>
        <View style={[styles.icon, { backgroundColor: Colors.selectedBg }]}>
          <Txt color={Colors.night} style={{ fontFamily: Fonts.sansBold, fontSize: 18, lineHeight: 24 }}>#</Txt>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={styles.optionTitle}>Join with an invite code</Txt>
          <Txt color={Colors.brown} style={styles.optionText}>Got a code from a friend? Type it in here.</Txt>
        </View>
        <Txt color={Colors.brown} style={styles.chev}>›</Txt>
      </Pressable>

      {!session ? (
        <Txt variant="caption" color={Colors.brown} style={{ textAlign: 'center' }}>
          Starting or joining a private circle asks you to sign in, so circles stay safe.
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.paper, padding: Space.xl, paddingTop: Space.xl + 8, gap: 14 },
  title: { fontFamily: Fonts.serifMedium, fontSize: 24, lineHeight: 31 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 20, backgroundColor: Colors.parchment, borderWidth: 1, borderColor: Colors.border },
  optionDark: { backgroundColor: '#2B231D', borderColor: '#2B231D' },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  optionTitle: { fontFamily: Fonts.sansBold, fontSize: 17, lineHeight: 23 },
  optionText: { fontSize: 14, lineHeight: 20 },
  chev: { fontSize: 24, lineHeight: 28 },
});
