import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Button, Txt } from '@/components/ui';
import { Colors, Fonts, Space } from '@/constants/theme';

/** A small sheet that asks for the invite code a friend shared, then opens the join screen. */
export default function InviteCode() {
  const [code, setCode] = useState('');
  const clean = code.replace(/\s+/g, '');

  const join = () => {
    if (clean.length < 4) return;
    router.replace({ pathname: '/join/[code]', params: { code: clean } });
  };

  return (
    <View style={styles.root}>
      <Txt variant="subheading">Have an invite code?</Txt>
      <Txt variant="small" color={Colors.inkSoft}>Enter the code a friend shared with you to join their prayer circle.</Txt>
      <TextInput
        value={code}
        onChangeText={(t) => setCode(t.toUpperCase())}
        placeholder="K7PM3X"
        placeholderTextColor="#B0A08A"
        autoCapitalize="characters"
        autoCorrect={false}
        autoFocus
        maxLength={12}
        returnKeyType="go"
        onSubmitEditing={join}
        style={styles.input}
        accessibilityLabel="Invite code"
      />
      <Button title="Join circle" disabled={clean.length < 4} onPress={join} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.parchment, padding: Space.xl, paddingTop: Space.xl + 8, gap: 12 },
  input: {
    minHeight: 56,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.paper,
    paddingHorizontal: 16,
    fontFamily: Fonts.sansBold,
    fontSize: 24,
    letterSpacing: 6,
    textAlign: 'center',
    color: Colors.ink,
  },
});
