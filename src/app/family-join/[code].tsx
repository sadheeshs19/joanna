import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { showCircleError } from '@/components/circle-bits';
import { Button, Card, Chip, Field, Screen, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { FAMILY_RELATIONS, joinFamily, previewFamily } from '@/lib/family';
import { useStore } from '@/lib/store';

/** Opened from a family invite link (joanna://family-join/<code>) or a typed code. */
export default function JoinFamily() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { session } = useAuth();
  const { profile } = useStore();
  const [fam, setFam] = useState<{ name: string; ownerName: string | null; members: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [relation, setRelation] = useState('');
  const [myName, setMyName] = useState(profile.name);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    previewFamily(code)
      .then(setFam)
      .catch((e) => setError(e instanceof Error ? e.message : 'This invite could not be opened.'));
  }, [code]);

  const join = async () => {
    setBusy(true);
    try {
      await joinFamily(code, myName.trim(), relation);
      router.replace('/family' as never);
    } catch (e) {
      showCircleError(e);
    } finally {
      setBusy(false);
    }
  };
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const owner = fam?.ownerName || fam?.members[0] || 'Your family';

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Txt variant="subheading">Family invite</Txt>
        <Pressable accessibilityRole="button" onPress={close} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt color={Colors.brown}>Close</Txt>
        </Pressable>
      </View>
      {error ? (
        <Card>
          <Txt variant="small" color={Colors.brown}>{error}</Txt>
        </Card>
      ) : !fam ? (
        <ActivityIndicator color={Colors.night} style={{ marginTop: 40 }} />
      ) : (
        <View style={{ gap: 16 }}>
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Txt variant="caption" color={Colors.brown} style={{ fontFamily: Fonts.sansBold, letterSpacing: 1.6 }}>JOANNA FAMILY</Txt>
            <Txt variant="title" style={{ textAlign: 'center' }}>{owner} invited you to {fam.name}</Txt>
            <Txt color={Colors.inkSoft} style={{ textAlign: 'center' }}>Pray for each other by name every night, from wherever you are.</Txt>
            <View style={styles.avatars}>
              {fam.members.slice(0, 8).map((m, i) => (
                <View key={`${m}${i}`} style={[styles.av, i > 0 && { marginLeft: -10 }]}>
                  <Txt style={{ fontFamily: Fonts.sansBold }} color={Colors.night}>{m.slice(0, 1).toUpperCase()}</Txt>
                </View>
              ))}
            </View>
          </View>
          <Field label="Your name, as your family knows you" value={myName} onChangeText={setMyName} placeholder="Mum, Ravi, Grandpa…" maxLength={40} autoCapitalize="words" />
          <View style={{ gap: 8 }}>
            <Txt variant="label">{owner} is your…</Txt>
            <View style={styles.chips}>
              {FAMILY_RELATIONS.map((r) => (
                <Chip key={r} label={r} selected={relation === r} onPress={() => setRelation(relation === r ? '' : r)} />
              ))}
            </View>
          </View>
          <Txt variant="caption" color={Colors.brown}>Your family will see the nights you pray and the requests you share with them. Your personal prayer requests stay private.</Txt>
          {session ? (
            <Button title={`Join ${fam.name}`} loading={busy} disabled={!myName.trim()} onPress={join} />
          ) : (
            <>
              <Button title="Sign in to join" onPress={() => router.push({ pathname: '/onboarding/account', params: { from: 'circles' } })} />
              <Txt variant="caption" color={Colors.brown} style={{ textAlign: 'center' }}>Signing in keeps your family together if you change phones.</Txt>
            </>
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8 },
  avatars: { flexDirection: 'row', marginTop: 6 },
  av: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.selectedBg, borderWidth: 2, borderColor: Colors.parchment, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
