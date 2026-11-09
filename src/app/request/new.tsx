import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';

import { Button, Card, Field, Screen, Txt } from '@/components/ui';
import { shareInviteLink } from '@/components/verse-card';
import { Colors, Fonts } from '@/constants/theme';
import { createInvite } from '@/lib/api';
import { useStore } from '@/lib/store';
import type { Visibility } from '@/lib/types';

const VISIBILITY: { id: Visibility; label: string; sub: string }[] = [
  { id: 'private', label: 'Just me', sub: 'Private' },
  { id: 'family', label: 'Family', sub: 'People I send it to' },
  { id: 'public', label: 'Public', sub: 'Anyone with link' },
];

const DAYS = [
  { label: 'No date', offset: null },
  { label: 'Today', offset: 0 },
  { label: 'Tomorrow', offset: 1 },
  { label: 'This week', offset: 6 },
];

export default function NewRequest() {
  const { profile, addRequest, updateRequest } = useStore();
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [forWhom, setForWhom] = useState<string[]>(['me']);
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [includeTonight, setIncludeTonight] = useState(true);
  const [unspoken, setUnspoken] = useState(false);
  const [dayIndex, setDayIndex] = useState(0);
  const [saving, setSaving] = useState(false);

  const people = [{ id: 'me', name: 'Me' }, ...profile.family.map((f) => ({ id: f.id, name: f.name }))];
  const toggleWho = (id: string) => setForWhom((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]));

  const save = async (share: boolean) => {
    const offset = DAYS[dayIndex].offset;
    const date = offset === null ? undefined : new Date(Date.now() + offset * 86_400_000).toISOString();
    const req = addRequest({
      title: title.trim(),
      details: details.trim() || undefined,
      forWhom,
      date,
      visibility,
      includeTonight,
    });
    if (share && visibility !== 'private') {
      setSaving(true);
      try {
        const { token, url } = await createInvite(req, profile, unspoken);
        updateRequest(req.id, { inviteToken: token });
        await shareInviteLink(unspoken ? null : req.title, url, profile.name);
      } catch {
        Alert.alert('Saved, but the link could not be created', 'You can share it later from your journal.');
      } finally {
        setSaving(false);
      }
    }
    router.back();
  };

  const canSave = title.trim().length > 0;

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.topButton}>
          <Txt color={Colors.brown}>Cancel</Txt>
        </Pressable>
        <Txt style={{ fontFamily: Fonts.sansBold }}>New request</Txt>
        <Pressable accessibilityRole="button" disabled={!canSave} onPress={() => save(false)} style={styles.topButton}>
          <Txt style={{ fontFamily: Fonts.sansBold }} color={canSave ? Colors.night : Colors.borderStrong}>Save</Txt>
        </Pressable>
      </View>

      <Field label="What would you like prayer for?" value={title} onChangeText={setTitle} placeholder="Amma's surgery" maxLength={80} />
      <Field label="Details (optional)" value={details} onChangeText={setDetails} placeholder="Pray for the doctors and a quick recovery." multiline maxLength={400} />

      <View style={{ gap: 10 }}>
        <Txt variant="label">Who is it for?</Txt>
        <View style={styles.wrap}>
          {people.map((p) => {
            const on = forWhom.includes(p.id);
            return (
              <Pressable key={p.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => toggleWho(p.id)} style={[styles.pill, on ? styles.pillOn : styles.pillOff]}>
                <Txt variant="small" style={{ fontFamily: on ? Fonts.sansBold : Fonts.sans }} color={on ? Colors.night : Colors.ink}>{p.name}</Txt>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <Txt variant="label">When?</Txt>
        <View style={styles.wrap}>
          {DAYS.map((d, i) => (
            <Pressable key={d.label} accessibilityRole="button" accessibilityState={{ selected: dayIndex === i }} onPress={() => setDayIndex(i)} style={[styles.pill, dayIndex === i ? styles.pillOn : styles.pillOff]}>
              <Txt variant="small" color={dayIndex === i ? Colors.night : Colors.ink}>{d.label}</Txt>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <Txt variant="label">Who can see this?</Txt>
        <View style={styles.segment} accessibilityRole="radiogroup">
          {VISIBILITY.map((v) => {
            const on = visibility === v.id;
            return (
              <Pressable key={v.id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setVisibility(v.id)} style={[styles.segmentItem, on && styles.segmentOn]}>
                <Txt variant="small" style={{ fontFamily: on ? Fonts.sansBold : Fonts.sansMedium }} color={on ? Colors.night : Colors.brown}>{v.label}</Txt>
                <Txt variant="caption" color={on ? Colors.night : Colors.brown}>{v.sub}</Txt>
              </Pressable>
            );
          })}
        </View>
        {visibility !== 'private' ? (
          <Card style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Txt>Unspoken request</Txt>
              <Txt variant="caption" color={Colors.brown}>The link asks for prayer without sharing the details.</Txt>
            </View>
            <Switch value={unspoken} onValueChange={setUnspoken} trackColor={{ true: Colors.night }} accessibilityLabel="Unspoken request" />
          </Card>
        ) : null}
      </View>

      <Card style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Txt>Include in tonight&apos;s prayer</Txt>
          <Txt variant="caption" color={Colors.brown}>Joanna will name it every night until answered.</Txt>
        </View>
        <Switch value={includeTonight} onValueChange={setIncludeTonight} trackColor={{ true: Colors.night }} accessibilityLabel="Include in tonight's prayer" />
      </Card>

      {visibility === 'private' ? (
        <Button title="Save request" onPress={() => save(false)} disabled={!canSave} />
      ) : (
        <Button title="Save and share prayer link" onPress={() => save(true)} disabled={!canSave} loading={saving} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center' },
  pillOn: { borderWidth: 2, borderColor: Colors.night, backgroundColor: Colors.selectedBg },
  pillOff: { borderWidth: 1, borderColor: Colors.borderStrong, backgroundColor: Colors.paper },
  segment: { flexDirection: 'row', gap: 6, padding: 4, borderRadius: 14, backgroundColor: Colors.sand },
  segmentItem: { flex: 1, minHeight: 52, borderRadius: 10, alignItems: 'center', justifyContent: 'center', gap: 2 },
  segmentOn: { backgroundColor: Colors.paper },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
