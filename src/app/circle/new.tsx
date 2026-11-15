import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { showCircleError } from '@/components/circle-bits';
import { Button, Card, Field, Screen, Txt } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { INVITE_BASE } from '@/lib/api';
import { agreedToGuidelines, agreeToGuidelines, createCircle, listCircles, rememberJoined } from '@/lib/circles';
import { useStore } from '@/lib/store';

const IDEAS = ['Our family', 'Small group', 'Praying for Mum', 'Church youth', 'Exam week'];

export default function NewCircle() {
  const { profile } = useStore();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (!agreed && !(await agreedToGuidelines())) return;
    setBusy(true);
    try {
      await agreeToGuidelines();
      const res = await createCircle(title.trim(), description.trim(), profile.name);
      listCircles().then((d) => rememberJoined(d.mine)).catch(() => {});
      const url = `${INVITE_BASE}/c/${res.inviteCode}`;
      router.replace({ pathname: '/circle/[id]', params: { id: res.id } });
      // Offer the invite link straight away.
      setTimeout(() => {
        Share.share({
          message: `Join our prayer circle "${title.trim()}" on Joanna. We pray for this every night 🙏 ${url}\n\nOr open Joanna, tap "Have an invite code?" on the Circles tab, and enter ${res.inviteCode}`,
        }).catch(() => {});
      }, 600);
    } catch (e) {
      showCircleError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Txt variant="subheading">Start a prayer circle</Txt>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt color={Colors.brown}>Cancel</Txt>
        </Pressable>
      </View>
      <Txt variant="small" color={Colors.inkSoft}>
        A private circle for the people you invite. Everyone in it prays each night, and Joanna includes the circle in their bedtime prayer. You can pin a verse and post updates.
      </Txt>

      <Field label="Name" value={title} onChangeText={setTitle} placeholder="Praying for Grandpa" maxLength={60} autoCapitalize="sentences" />
      <View style={styles.ideas}>
        {IDEAS.map((i) => (
          <Pressable key={i} accessibilityRole="button" onPress={() => setTitle(i)} style={styles.idea}>
            <Txt variant="caption">{i}</Txt>
          </Pressable>
        ))}
      </View>
      <Field
        label="What are we praying for? (optional)"
        value={description}
        onChangeText={setDescription}
        placeholder="Grandpa's heart surgery and recovery, and strength for Grandma."
        multiline
        maxLength={300}
      />

      <Card>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed(!agreed)} style={styles.check}>
          <View style={[styles.box, agreed && styles.boxOn]}>{agreed ? <Txt color={Colors.moon} style={{ fontSize: 14 }}>✓</Txt> : null}</View>
          <Txt variant="small" style={{ flex: 1 }}>
            I&apos;ll keep this circle kind and prayerful, and follow the{' '}
            <Txt variant="small" color={Colors.night} style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/circle/guidelines' as never)}>
              community guidelines
            </Txt>
            . Posts can be reported and removed.
          </Txt>
        </Pressable>
      </Card>

      <Button title="Create circle" loading={busy} disabled={title.trim().length < 3 || !agreed} onPress={create} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -6 },
  idea: { borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, minHeight: 36, justifyContent: 'center' },
  check: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: Colors.night, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  boxOn: { backgroundColor: Colors.night },
});
