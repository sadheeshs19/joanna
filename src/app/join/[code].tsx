import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { CircleIcon, countLine, showCircleError } from '@/components/circle-bits';
import { Button, Card, Screen, Txt } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { joinCircle, listCircles, previewInvite, rememberJoined, type CircleSummary } from '@/lib/circles';
import { useStore } from '@/lib/store';

/** Opened from an invite link (joanna://join/<code>). */
export default function Join() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { session } = useAuth();
  const { profile } = useStore();
  const [c, setC] = useState<CircleSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    previewInvite(code)
      .then(setC)
      .catch((e) => setError(e instanceof Error ? e.message : 'This invite link could not be opened.'));
  }, [code]);

  const join = async () => {
    setBusy(true);
    try {
      const { id } = await joinCircle(code, profile.name);
      listCircles().then((d) => rememberJoined(d.mine)).catch(() => {});
      router.replace({ pathname: '/circle/[id]', params: { id } });
    } catch (e) {
      showCircleError(e);
    } finally {
      setBusy(false);
    }
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Txt variant="subheading">Prayer circle invite</Txt>
        <Pressable accessibilityRole="button" onPress={close} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt color={Colors.brown}>Close</Txt>
        </Pressable>
      </View>

      {error ? (
        <Card>
          <Txt variant="small" color={Colors.brown}>{error}</Txt>
        </Card>
      ) : !c ? (
        <ActivityIndicator color={Colors.night} style={{ marginTop: 40 }} />
      ) : (
        <View style={{ gap: 16 }}>
          <View style={{ alignItems: 'center', gap: 10 }}>
            <CircleIcon icon={c.icon} size={64} />
            <Txt variant="title" style={{ textAlign: 'center' }}>{c.title}</Txt>
            {c.description ? <Txt color={Colors.inkSoft} style={{ textAlign: 'center' }}>{c.description}</Txt> : null}
            <Txt variant="caption" color={Colors.brown}>
              {[c.ownerName ? `Started by ${c.ownerName}` : null, countLine(c)].filter(Boolean).join(' · ')}
            </Txt>
          </View>
          {c.verse ? (
            <Card>
              <Txt variant="verse">&ldquo;{c.verse.text}&rdquo;</Txt>
              <Txt variant="small" color={Colors.brown}>{c.verse.ref} (KJV)</Txt>
            </Card>
          ) : null}
          <Txt variant="small" color={Colors.inkSoft} style={{ textAlign: 'center' }}>
            When you join, Joanna remembers this circle in your bedtime prayer, and you can share encouragement with the others.
          </Txt>
          {session ? (
            <Button title="Join circle" loading={busy} onPress={join} />
          ) : (
            <>
              <Button title="Sign in to join" onPress={() => router.push({ pathname: '/onboarding/account', params: { from: 'circles' } })} />
              <Txt variant="caption" color={Colors.brown} style={{ textAlign: 'center' }}>Signing in keeps private circles safe for everyone in them.</Txt>
            </>
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
