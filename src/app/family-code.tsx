import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Field, Screen, Txt } from '@/components/ui';
import { Colors } from '@/constants/theme';

/** Join a family with the code someone sent. */
export default function FamilyCode() {
  const [code, setCode] = useState('');
  const go = () => router.replace(`/family-join/${encodeURIComponent(code.trim().replace(/\s+/g, '').toUpperCase())}` as never);
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={{ gap: 6, paddingTop: 8 }}>
        <Txt variant="subheading">Join a family</Txt>
        <Txt variant="small" color={Colors.brown}>Enter the 6-letter code from your family&apos;s invite.</Txt>
      </View>
      <Field label="Family code" value={code} onChangeText={setCode} placeholder="K7PQ2M" autoCapitalize="characters" autoCorrect={false} maxLength={12} onSubmitEditing={go} />
      <Button title="Continue" disabled={code.trim().length < 4} onPress={go} />
    </Screen>
  );
}
