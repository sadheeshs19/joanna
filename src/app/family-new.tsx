import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { showCircleError } from '@/components/circle-bits';
import { Button, Field, Screen, Txt } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { createFamily, familyInviteMessage } from '@/lib/family';
import { useStore } from '@/lib/store';

/** Start a Joanna Family, then share the invite straight away. */
export default function NewFamily() {
  const { profile } = useStore();
  const [name, setName] = useState('');
  const [myName, setMyName] = useState(profile.name);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    try {
      const f = await createFamily(name.trim(), myName.trim());
      router.back();
      setTimeout(() => Share.share({ message: familyInviteMessage(f, myName.trim()) }).catch(() => {}), 500);
    } catch (e) {
      showCircleError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Txt variant="subheading">Start your family</Txt>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt color={Colors.brown}>Cancel</Txt>
        </Pressable>
      </View>
      <Txt color={Colors.inkSoft}>
        Invite your family, wherever they live. Each person keeps their own bedtime prayer, with everyone in the family named in it, and you&apos;ll know when they&apos;ve prayed for you.
      </Txt>
      <Field label="Family name" value={name} onChangeText={setName} placeholder={profile.name ? `The ${profile.name} family` : 'The Thomas family'} maxLength={50} autoCapitalize="words" />
      <Field label="Your name, as your family knows you" value={myName} onChangeText={setMyName} placeholder="Mum, Ravi, Grandpa…" maxLength={40} autoCapitalize="words" />
      <Txt variant="caption" color={Colors.brown}>Your family sees the nights you pray and the requests you share with them. Your personal prayer requests stay private.</Txt>
      <Button title="Create and invite" loading={busy} disabled={!myName.trim()} onPress={create} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8 },
});
