import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';

import { Button, Card, Field, Screen, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { SITE_URL } from '@/lib/api';
import { KidsPrayers } from '@/components/kids-prayers';
import { PrayerRequests } from '@/components/prayer-requests';
import { FamilySection } from '@/components/family-section';
import { useStore } from '@/lib/store';

export default function Family() {
  const { profile, requests, addFamily, removeFamily, updateFamily } = useStore();
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRelation, setEditRelation] = useState('');
  const editing = profile.family.find((f) => f.id === editingId) ?? null;

  const startEdit = (id: string) => {
    const f = profile.family.find((m) => m.id === id);
    if (!f) return;
    setEditingId(id);
    setEditName(f.name);
    setEditRelation(f.relation);
  };

  const confirmRemove = (id: string, who: string) =>
    Alert.alert(`Remove ${who}?`, 'Joanna will stop naming them in your prayers.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          removeFamily(id);
          setEditingId(null);
        },
      },
    ]);
  const shared = requests.filter((r) => r.status === 'open' && r.prayedCount > 0);

  const inviteToApp = () =>
    Share.share({
      message: `I've been using Joanna for bedtime prayer. It prays for our family by name every night 🙏 ${SITE_URL}`,
    });

  return (
    <Screen>
      <Txt variant="title" style={{ paddingTop: 8 }}>Family</Txt>

      <FamilySection />

      <PrayerRequests />

      <View style={{ gap: 10 }}>
        <Txt variant="label">In your prayers</Txt>
        {profile.family.length === 0 ? (
          <Txt variant="small" color={Colors.brown}>Add the people you want Joanna to pray for by name.</Txt>
        ) : (
          <Txt variant="small" color={Colors.brown}>Tap a name to change or remove it.</Txt>
        )}
        <View style={styles.people}>
          {profile.family.map((f) => (
            <Pressable
              key={f.id}
              accessibilityRole="button"
              accessibilityLabel={`${f.name}, ${f.relation}. Tap to change`}
              accessibilityState={{ selected: f.id === editingId }}
              onPress={() => startEdit(f.id)}
              onLongPress={() => confirmRemove(f.id, f.name)}
              style={{ alignItems: 'center', gap: 6, width: 64 }}>
              <View style={[styles.avatar, f.id === editingId && { borderWidth: 2, borderColor: Colors.night }]}>
                <Txt style={{ fontFamily: Fonts.sansBold }} color={Colors.night}>{f.name.slice(0, 1).toUpperCase()}</Txt>
              </View>
              <Txt variant="caption" numberOfLines={1}>{f.name}</Txt>
            </Pressable>
          ))}
        </View>
        {editing ? (
          <Card>
            <Txt variant="label">Change {editing.name}</Txt>
            <Field label="Name" value={editName} onChangeText={setEditName} autoCapitalize="words" />
            <Field label="Relation" value={editRelation} onChangeText={setEditRelation} placeholder="Mother" autoCapitalize="words" />
            <Button
              title="Save"
              small
              disabled={!editName.trim()}
              onPress={() => {
                updateFamily(editing.id, { name: editName, relation: editRelation });
                setEditingId(null);
              }}
            />
            <Button title={`Remove ${editing.name}`} kind="secondary" small onPress={() => confirmRemove(editing.id, editing.name)} />
            <Button title="Cancel" kind="secondary" small onPress={() => setEditingId(null)} />
          </Card>
        ) : null}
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

      <KidsPrayers />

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
