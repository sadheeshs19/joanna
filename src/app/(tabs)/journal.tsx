import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Badge, Button, Card, Screen, Txt } from '@/components/ui';
import { shareInviteLink } from '@/components/verse-card';
import { Colors, Fonts } from '@/constants/theme';
import { createInvite, fetchPrayed, INVITE_BASE, markInviteAnswered } from '@/lib/api';
import { useFamily } from '@/lib/family';
import { useStore, whoName } from '@/lib/store';
import type { PrayerRequest } from '@/lib/types';

function shortDate(iso?: string) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function Journal() {
  const { profile, requests, updateRequest, markAnswered } = useStore();
  const [tab, setTab] = useState<'open' | 'answered'>('open');
  const [inviting, setInviting] = useState<string | null>(null);
  // Joanna Family: the family's requests are prayed for too, so they're listed here as well
  const { family } = useFamily();
  const familyList = (family?.requests ?? []).filter((r) => r.status === tab);

  const list = requests.filter((r) => r.status === tab);
  const openCount = requests.filter((r) => r.status === 'open').length;
  const answeredCount = requests.length - openCount;

  // Refresh "I prayed" counts for shared requests.
  const refresh = useCallback(async () => {
    const tokens = requests.filter((r) => r.inviteToken).map((r) => r.inviteToken!);
    if (!tokens.length) return;
    try {
      const status = await fetchPrayed(tokens);
      for (const r of requests) {
        const s = r.inviteToken ? status[r.inviteToken] : undefined;
        if (s && (s.count !== r.prayedCount || s.names.length !== r.prayedNames.length)) {
          updateRequest(r.id, { prayedCount: s.count, prayedNames: s.names });
        }
      }
    } catch {
      // Offline: keep the last known counts.
    }
  }, [requests, updateRequest]);

  useEffect(() => {
    refresh();
    // Only on open of the tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const invite = async (r: PrayerRequest) => {
    if (r.visibility === 'private') {
      Alert.alert('This request is private', 'Change it to Family or Public to invite others to pray.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Make it family', onPress: () => updateRequest(r.id, { visibility: 'family' }) },
      ]);
      return;
    }
    setInviting(r.id);
    try {
      let token = r.inviteToken;
      let url: string;
      if (!token) {
        const created = await createInvite(r, profile);
        token = created.token;
        url = created.url;
        updateRequest(r.id, { inviteToken: token });
      } else {
        url = `${INVITE_BASE}/p/${token}`;
      }
      await shareInviteLink(r.title, url, profile.name);
    } catch {
      Alert.alert('Could not create the link', 'Check your connection and try again.');
    } finally {
      setInviting(null);
    }
  };

  const answered = (r: PrayerRequest) => {
    const done = (note?: string) => {
      markAnswered(r.id, note?.trim() || undefined);
      if (r.inviteToken) markInviteAnswered(r.inviteToken, note).catch(() => {});
    };
    if (Platform.OS === 'ios') {
      Alert.prompt('Prayer answered 🙏', 'Add a short note about how (optional).', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Save', onPress: (note?: string) => done(note) },
      ]);
    } else {
      done();
    }
  };

  return (
    <Screen>
      <View style={styles.header}>
        <Txt variant="title">Your prayers</Txt>
        <Pressable accessibilityRole="button" accessibilityLabel="New request" onPress={() => router.push('/request/new')} style={styles.add}>
          <Txt color={Colors.moon} style={{ fontSize: 22 }}>+</Txt>
        </Pressable>
      </View>

      {/* Let it go: write what you're carrying and burn it at the candle */}
      <Pressable accessibilityRole="button" accessibilityLabel="Let it go. Write what you're carrying and burn it at the candle" onPress={() => router.push('/let-go' as never)} style={styles.letGo}>
        <Txt style={{ fontSize: 26 }}>🕯</Txt>
        <View style={{ flex: 1 }}>
          <Txt style={{ fontFamily: Fonts.sansBold }} color={Colors.moon}>Let it go</Txt>
          <Txt variant="small" color={Colors.moonSoft}>Forgive, give God a worry, or leave a regret. Write it, then burn it at the candle.</Txt>
        </View>
        <Txt color={Colors.moon} style={{ fontFamily: Fonts.sansBold }}>›</Txt>
      </Pressable>

      <View style={styles.tabs} accessibilityRole="tablist">
        {(['open', 'answered'] as const).map((t) => (
          <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => setTab(t)} style={[styles.tab, tab === t && styles.tabOn]}>
            <Txt variant="small" style={{ fontFamily: tab === t ? Fonts.sansBold : Fonts.sansMedium }} color={tab === t ? Colors.ink : Colors.brown}>
              {t === 'open' ? `Open · ${openCount}` : `Answered · ${answeredCount}`}
            </Txt>
          </Pressable>
        ))}
      </View>

      {list.length === 0 && familyList.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
          <Txt variant="subheading">{tab === 'open' ? 'Start your first request' : 'Answered prayers appear here'}</Txt>
          <Txt variant="small" color={Colors.brown} style={{ textAlign: 'center' }}>
            {tab === 'open' ? 'Joanna will name it in your prayer each night until it is answered.' : 'Mark a request answered to remember how God provided.'}
          </Txt>
          {tab === 'open' ? <Button title="Add a request" small onPress={() => router.push('/request/new')} style={{ marginTop: 8 }} /> : null}
        </Card>
      ) : null}

      {list.map((r) => {
        const names = r.forWhom.map((id) => whoName(profile, id)).filter(Boolean);
        return (
          <Card key={r.id}>
            <View style={styles.rowBetween}>
              <Txt style={{ fontFamily: Fonts.sansBold, flex: 1 }}>{r.title}</Txt>
              {r.status === 'answered' ? <Badge label="Answered" tone="answered" /> : <Txt variant="caption" color={Colors.brown}>{r.date ? shortDate(r.date) : 'Ongoing'}</Txt>}
            </View>
            {r.details ? <Txt variant="small" color={Colors.inkSoft}>{r.details}</Txt> : null}
            {r.status === 'answered' && r.answeredNote ? <Txt variant="small" color={Colors.answeredInk}>“{r.answeredNote}”</Txt> : null}
            <Txt variant="caption" color={Colors.brown}>
              {[names.length ? `For ${names.join(', ')}` : null, r.visibility === 'private' ? 'Private' : r.visibility === 'family' ? 'Family' : 'Public']
                .filter(Boolean)
                .join(' · ')}
            </Txt>
            {r.prayedCount > 0 ? (
              <Txt variant="caption" color={Colors.night} style={{ fontFamily: Fonts.sansMedium }}>
                {r.prayedCount} {r.prayedCount === 1 ? 'person' : 'people'} prayed{r.prayedNames.length ? `: ${r.prayedNames.slice(0, 3).join(', ')}${r.prayedCount > 3 ? '…' : ''}` : ''}
              </Txt>
            ) : null}
            {r.status === 'open' ? (
              <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
                <Button title="Invite to pray" kind="secondary" small loading={inviting === r.id} onPress={() => invite(r)} />
                <Button title="Answered" kind="answered" small onPress={() => answered(r)} />
              </View>
            ) : null}
          </Card>
        );
      })}

      {familyList.length ? (
        <View style={{ gap: 10 }}>
          <View style={styles.rowBetween}>
            <Txt variant="label">From {family?.name ?? 'your family'}</Txt>
            <Pressable accessibilityRole="button" onPress={() => router.push('/family' as never)} hitSlop={8} style={{ minHeight: 36, justifyContent: 'center' }}>
              <Txt variant="small" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>Family ›</Txt>
            </Pressable>
          </View>
          {familyList.map((r) => (
            <Pressable key={r.id} accessibilityRole="button" onPress={() => router.push('/family' as never)}>
              <Card>
                <View style={styles.rowBetween}>
                  <Txt style={{ fontFamily: Fonts.sansBold, flex: 1 }}>{r.title}</Txt>
                  {r.status === 'answered' ? <Badge label="Answered" tone="answered" /> : <Txt variant="caption" color={Colors.brown}>🏠 Family</Txt>}
                </View>
                {r.details ? <Txt variant="small" color={Colors.inkSoft}>{r.details}</Txt> : null}
                <Txt variant="caption" color={Colors.brown}>
                  {[`From ${r.mine ? 'you' : r.authorName}`, r.prayedBy.length ? `${r.prayedBy.length} prayed` : null].filter(Boolean).join(' · ')}
                </Txt>
              </Card>
            </Pressable>
          ))}
        </View>
      ) : null}

      {tab === 'open' && (list.length || familyList.length) ? (
        <Txt variant="caption" color={Colors.brown} style={{ textAlign: 'center' }}>Open requests are included in tonight&apos;s prayer.</Txt>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  letGo: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 14, backgroundColor: '#1c1824', borderWidth: 1, borderColor: 'rgba(214,180,108,0.35)' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8 },
  add: { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.night, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 14, backgroundColor: Colors.sand },
  tab: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: Colors.paper },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
});
