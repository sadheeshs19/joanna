import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { Button, Card, Field, Screen, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { SITE_URL } from '@/lib/api';
import { useStore } from '@/lib/store';

export default function Family() {
  const { profile, requests, addFamily, removeFamily } = useStore();
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const shared = requests.filter((r) => r.status === 'open' && r.prayedCount > 0);

  const inviteToApp = () =>
    Share.share({
      message: `I've been using Joanna for bedtime prayer. It prays for our family by name every night 🙏 ${SITE_URL}`,
    });

  return (
    <Screen>
      <Txt variant="title" style={{ paddingTop: 8 }}>Family</Txt>

      <View style={{ gap: 10 }}>
        <Txt variant="label">In your prayers</Txt>
        {profile.family.length === 0 ? <Txt variant="small" color={Colors.brown}>Add the people you want Joanna to pray for by name.</Txt> : null}
        <View style={styles.people}>
          {profile.family.map((f) => (
            <Pressable
              key={f.id}
              accessibilityRole="button"
              accessibilityLabel={`${f.name}, ${f.relation}. Long press to remove`}
              onLongPress={() => removeFamily(f.id)}
              style={{ alignItems: 'center', gap: 6, width: 64 }}>
              <View style={styles.avatar}>
                <Txt style={{ fontFamily: Fonts.sansBold }} color={Colors.night}>{f.name.slice(0, 1).toUpperCase()}</Txt>
              </View>
              <Txt variant="caption" numberOfLines={1}>{f.name}</Txt>
            </Pressable>
          ))}
        </View>
        <Card>
          <Field label="Add someone" value={name} onChangeText={setName} placeholder="Name" autoCapitalize="words" />
          <Field label="Relation (optional)" value={relation} onChangeText={setRelation} placeholder="Sister" autoCapitalize="words" />
          <Button
            title="Add to my prayers"
            kind="secondary"
            small
            disabled={!name.trim()}
            onPress={() => {
              addFamily(name, relation || 'Family');
              setName('');
              setRelation('');
            }}
          />
        </Card>
      </View>

      <View style={{ gap: 10 }}>
        <Txt variant="label">Praying along with you</Txt>
        {shared.length === 0 ? (
          <Card>
            <Txt variant="small" color={Colors.brown}>
              When you invite people to pray for a request, you&apos;ll see who prayed here.
            </Txt>
            <Button title="Add a request" small onPress={() => router.push('/request/new')} />
          </Card>
        ) : (
          shared.map((r) => (
            <Card key={r.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Txt style={{ fontFamily: Fonts.sansBold, flex: 1 }}>{r.title}</Txt>
                <Txt variant="caption" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>{r.prayedCount} prayed</Txt>
              </View>
              {r.prayedNames.length ? (
                <Txt variant="small" color={Colors.inkSoft}>
                  {r.prayedNames.slice(0, 3).join(', ')}
                  {r.prayedCount > 3 ? ` and ${r.prayedCount - 3} others` : ''} prayed for this.
                </Txt>
              ) : null}
            </Card>
          ))
        )}
      </View>

      <Button title="Invite family to Joanna" kind="secondary" onPress={inviteToApp} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: Colors.selectedBg, alignItems: 'center', justifyContent: 'center' },
});
