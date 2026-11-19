import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, View } from 'react-native';

import { Button, Card, Field, Screen, Txt } from '@/components/ui';
import { shareInviteLink } from '@/components/verse-card';
import { Colors, Fonts } from '@/constants/theme';
import { showCircleError } from '@/components/circle-bits';
import { createInvite } from '@/lib/api';
import { addFamilyRequest, useFamily } from '@/lib/family';
import { useStore } from '@/lib/store';
import type { Visibility } from '@/lib/types';

// Who prays for it: you (private), your Joanna Family, or people you send a link to.
type Who = Visibility | 'joanna-family';
const WHO: { id: Who; label: string; sub: string }[] = [
  { id: 'private', label: 'Just me', sub: 'Private. Joanna names it in your prayer each night.' },
  { id: 'joanna-family', label: 'My family', sub: '' },
  { id: 'family', label: 'People I send a link to', sub: 'A private link for friends or your church.' },
  { id: 'public', label: 'Anyone with the link', sub: 'You can post it anywhere.' },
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
  const [who, setWho] = useState<Who>('private');
  const { family } = useFamily();
  const toFamily = who === 'joanna-family';
  const visibility: Visibility = who === 'joanna-family' ? 'private' : who;
  const [includeTonight, setIncludeTonight] = useState(true);
  const [unspoken, setUnspoken] = useState(false);
  const [dayIndex, setDayIndex] = useState(0);
  const [saving, setSaving] = useState(false);

  const people = [{ id: 'me', name: 'Me' }, ...profile.family.map((f) => ({ id: f.id, name: f.name }))];
  const toggleWho = (id: string) => setForWhom((w) => (w.includes(id) ? w.filter((x) => x !== id) : [...w, id]));

  const save = async (share: boolean) => {
    const offset = DAYS[dayIndex].offset;
    const date = offset === null ? undefined : new Date(Date.now() + offset * 86_400_000).toISOString();
    if (toFamily) {
      // Goes into everyone's prayer in the family (yours too), so it isn't also kept as a personal request.
      setSaving(true);
      try {
        const names = forWhom.filter((id) => id !== 'me').map((id) => profile.family.find((f) => f.id === id)?.name).filter(Boolean);
        const more = [names.length ? `For ${names.join(', ')}.` : '', details.trim()].filter(Boolean).join(' ');
        await addFamilyRequest(title.trim(), more, date ? date.slice(0, 10) : null);
        router.back();
      } catch (e) {
        showCircleError(e);
      } finally {
        setSaving(false);
      }
      return;
    }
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
        Alert.alert('Saved, but the link could not be created', 'You can share it later from the Family tab.');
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

      <Field label="What would you like prayer for?" value={title} onChangeText={setTitle} placeholder="Mom's surgery" maxLength={80} />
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
        <Txt variant="label">Who should pray for it?</Txt>
        <View style={{ gap: 8 }} accessibilityRole="radiogroup">
          {WHO.map((v) => {
            const on = who === v.id;
            const fam = v.id === 'joanna-family';
            const sub = fam ? (family ? `Goes into everyone's prayer in ${family.name}.` : 'Start a Joanna Family to pray with family on their own phones.') : v.sub;
            return (
              <Pressable
                key={v.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => (fam && !family ? router.push('/family-new' as never) : setWho(v.id))}
                style={[styles.who, on && styles.whoOn]}>
                <View style={[styles.dot, on && styles.dotOn]} />
                <View style={{ flex: 1 }}>
                  <Txt style={{ fontFamily: on ? Fonts.sansBold : Fonts.sansMedium }} color={on ? Colors.night : Colors.ink}>
                    {v.label}
                    {fam && !family ? ' ›' : ''}
                  </Txt>
                  <Txt variant="caption" color={Colors.brown}>{sub}</Txt>
                </View>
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

      {toFamily ? null : (
      <Card style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Txt>Include in tonight&apos;s prayer</Txt>
          <Txt variant="caption" color={Colors.brown}>Joanna will name it every night until answered.</Txt>
        </View>
        <Switch value={includeTonight} onValueChange={setIncludeTonight} trackColor={{ true: Colors.night }} accessibilityLabel="Include in tonight's prayer" />
      </Card>
      )}

      {toFamily ? (
        <Button title="Ask my family to pray" onPress={() => save(false)} disabled={!canSave} loading={saving} />
      ) : visibility === 'private' ? (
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
  who: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: Colors.borderStrong, backgroundColor: Colors.paper, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, minHeight: 52 },
  whoOn: { borderWidth: 2, borderColor: Colors.night, backgroundColor: Colors.selectedBg },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: Colors.borderStrong },
  dotOn: { borderColor: Colors.night, backgroundColor: Colors.night },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
