import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { showCircleError } from '@/components/circle-bits';
import { Button, Card, Field, Screen, Txt } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { agreedToGuidelines, agreeToGuidelines, askForPrayer } from '@/lib/circles';
import { useStore } from '@/lib/store';

/** Ask a circle to pray for something. */
export default function AskForPrayer() {
  const { circleId, open } = useLocalSearchParams<{ circleId: string; open?: string }>();
  const { profile } = useStore();
  const [body, setBody] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [busy, setBusy] = useState(false);
  const openCircle = open === '1';
  const firstName = (profile.name || 'Friend').split(' ')[0];

  const post = async () => {
    if (!(await agreedToGuidelines())) await agreeToGuidelines(); // agreeing is part of this screen's note below
    setBusy(true);
    try {
      await askForPrayer(circleId, body.trim(), firstName, anonymous);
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
        <Txt variant="subheading">Ask for prayer</Txt>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt color={Colors.brown}>Cancel</Txt>
        </Pressable>
      </View>
      <Txt variant="small" color={Colors.inkSoft}>
        {openCircle
          ? 'Everyone using Joanna can see requests in this circle and pray for you.'
          : 'Only people in this circle can see your request and pray for you.'}{' '}
        You&apos;ll get a notification as people pray.
      </Txt>

      <Field
        label="What would you like prayer for?"
        value={body}
        onChangeText={setBody}
        placeholder="Please pray for my mum's surgery on Thursday, and for peace for our family while we wait."
        multiline
        maxLength={500}
      />

      <Card>
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: anonymous }} onPress={() => setAnonymous(!anonymous)} style={styles.check}>
          <View style={[styles.box, anonymous && styles.boxOn]}>{anonymous ? <Txt color={Colors.moon} style={{ fontSize: 14 }}>✓</Txt> : null}</View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt>Post without my name</Txt>
            <Txt variant="caption" color={Colors.brown}>{anonymous ? 'It will show as "Someone".' : `It will show as "${firstName}".`}</Txt>
          </View>
        </Pressable>
      </Card>

      <Txt variant="caption" color={Colors.brown}>
        Please don&apos;t include phone numbers, addresses or other private details, and only share someone else&apos;s news if they&apos;re happy for you to. By sharing, you agree to the{' '}
        <Txt variant="caption" color={Colors.night} style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/circle/guidelines' as never)}>
          community guidelines
        </Txt>
        , are checked before they appear, and can be reported.
      </Txt>

      <Button title="Share request" loading={busy} disabled={body.trim().length < 5} onPress={post} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  check: { flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 44 },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: Colors.night, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: Colors.night },
});
