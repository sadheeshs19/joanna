import { router } from 'expo-router';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Button, Screen, Txt } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { INVITE_BASE } from '@/lib/api';

const RULES = [
  ['Be kind', 'Write the way you would speak in church: gentle, encouraging and respectful of every Christian tradition.'],
  ['Pray, don’t preach at people', 'Share prayers, verses, thanks and news. No arguments, mocking, insults or hate of any kind.'],
  ['Keep it safe', 'No sexual content, threats, bullying, or anything that puts someone at risk.'],
  ['Protect privacy', 'Don’t post phone numbers, addresses or other people’s private details. Share someone’s news only if they are happy for you to.'],
  ['No links or selling', 'Links, adverts, fundraising and spam are removed.'],
  ['If someone is in danger', 'Circles are not monitored live. If you or someone else is in danger, contact local emergency services or a crisis line now.'],
] as const;

export default function Guidelines() {
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Txt variant="subheading">Circle guidelines</Txt>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt color={Colors.brown}>Done</Txt>
        </Pressable>
      </View>
      {RULES.map(([h, b]) => (
        <View key={h} style={{ gap: 4 }}>
          <Txt variant="label">{h}</Txt>
          <Txt variant="small" color={Colors.inkSoft}>{b}</Txt>
        </View>
      ))}
      <View style={{ gap: 4 }}>
        <Txt variant="label">How we keep circles safe</Txt>
        <Txt variant="small" color={Colors.inkSoft}>
          Every comment is checked before it appears. You can report any comment or circle, and block anyone, from the ⋯ menu. Reports are reviewed within 24 hours, content that breaks these guidelines is removed, and people who post it can lose the ability to post.
        </Txt>
      </View>
      <Button title="Full guidelines on the web" kind="secondary" small onPress={() => Linking.openURL(`${INVITE_BASE}/community`).catch(() => {})} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
