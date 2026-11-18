import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { showCircleError } from '@/components/circle-bits';
import { Button, Chip, Field, Screen, Txt } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { addFamilyRequest } from '@/lib/family';

const FOR = [
  { label: 'Until it’s answered', days: 0 },
  { label: '1 week', days: 7 },
  { label: '1 month', days: 30 },
];

/** Ask the whole family to pray: it goes into everyone's prayer tonight. */
export default function FamilyRequest() {
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [days, setDays] = useState(0);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      const until = days ? new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10) : null;
      await addFamilyRequest(title.trim(), details.trim(), until);
      router.back();
    } catch (e) {
      showCircleError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Txt variant="subheading">Ask your family to pray</Txt>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt color={Colors.brown}>Cancel</Txt>
        </Pressable>
      </View>
      <Txt color={Colors.inkSoft}>It goes into everyone&apos;s bedtime prayer tonight, and they&apos;ll get a notification.</Txt>
      <Field label="What should we pray for?" value={title} onChangeText={setTitle} placeholder="Dad's surgery on Friday" maxLength={80} autoCapitalize="sentences" />
      <Field label="More details (optional)" value={details} onChangeText={setDetails} placeholder="For the doctors, and for a quick recovery" maxLength={400} multiline autoCapitalize="sentences" />
      <View style={{ gap: 8 }}>
        <Txt variant="label">Pray for it</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FOR.map((f) => (
            <Chip key={f.label} label={f.label} selected={days === f.days} onPress={() => setDays(f.days)} />
          ))}
        </View>
      </View>
      <Button title="Ask the family" loading={busy} disabled={title.trim().length < 3} onPress={send} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8 },
});
