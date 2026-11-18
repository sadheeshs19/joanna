import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';

import { Button, Card, Field, Screen, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { SITE_URL } from '@/lib/api';
import { CHILD, childNights } from '@/lib/kids';
import { usePurchases } from '@/lib/purchases';
import { useStore } from '@/lib/store';
import { streakInfo, type NightState } from '@/lib/streak';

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

/** For parents: which nights each child heard their bedtime prayer to the end. */
function KidsPrayers() {
  const { profile } = useStore();
  const { isPremium } = usePurchases();
  const kids = profile.family.filter((f) => CHILD.test(f.relation));
  if (!kids.length) return null;
  const start = (name: string, relation: string) =>
    isPremium ? router.push({ pathname: '/kids-start', params: { child: name, childRelation: relation } }) : router.push({ pathname: '/onboarding/paywall', params: { from: 'app' } });
  return (
    <View style={{ gap: 10 }}>
      <Txt variant="label">Kids&apos; bedtime prayers</Txt>
      {kids.map((k) => {
        const info = streakInfo(childNights(profile, k.name));
        return (
          <Card key={k.id}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <Txt style={{ fontFamily: Fonts.sansBold, flex: 1 }}>{k.name}</Txt>
              <Txt variant="small" color={info.prayedTonight ? Colors.night : Colors.brown} style={{ fontFamily: Fonts.sansBold }}>
                {info.prayedTonight ? '✓ Prayed tonight' : 'Not yet tonight'}
              </Txt>
            </View>
            <View style={styles.kidWeek} accessibilityLabel={`Last seven nights: ${info.week.filter((w) => w.state === 'lit').length} prayers finished`}>
              {info.week.map((w) => (
                <View key={w.key} style={{ alignItems: 'center', gap: 4, flex: 1 }}>
                  <KidCandle state={w.state} />
                  <Txt variant="caption" color={w.state === 'tonight' ? Colors.night : Colors.brown}>{w.state === 'tonight' ? 'Tonight' : w.label}</Txt>
                </View>
              ))}
            </View>
            <Txt variant="small" color={Colors.inkSoft}>
              {info.count >= 2
                ? `🕯 ${info.count} nights in a row · ${info.total} prayers finished`
                : info.total
                  ? `${info.total} ${info.total === 1 ? 'prayer' : 'prayers'} finished`
                  : `When ${k.name} hears their prayer to the end, a candle lights here.`}
            </Txt>
            {info.prayedTonight ? null : <Button title={`Start ${k.name}'s prayer`} small onPress={() => start(k.name, k.relation)} />}
          </Card>
        );
      })}
    </View>
  );
}

function KidCandle({ state }: { state: NightState }) {
  const lit = state === 'lit' || state === 'grace';
  return (
    <View style={{ alignItems: 'center', height: 36, justifyContent: 'flex-end' }}>
      {lit ? <View style={styles.kidFlame} /> : <View style={styles.kidWick} />}
      <View style={[styles.kidBody, state === 'missed' && { opacity: 0.35 }, state === 'tonight' && { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: Colors.brown }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  kidWeek: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  kidFlame: { width: 8, height: 12, borderRadius: 6, borderTopLeftRadius: 1, backgroundColor: '#F4B860', transform: [{ rotate: '45deg' }], marginBottom: 3 },
  kidWick: { width: 2, height: 5, backgroundColor: Colors.brown, marginBottom: 2, opacity: 0.6 },
  kidBody: { width: 13, height: 20, borderRadius: 3, backgroundColor: '#E9DFC9' },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: Colors.selectedBg, alignItems: 'center', justifyContent: 'center' },
});
