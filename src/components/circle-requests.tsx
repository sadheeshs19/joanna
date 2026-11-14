import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { showCircleError, timeAgo } from '@/components/circle-bits';
import { Button, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { blockUser, deleteRequest, listRequests, markAnswered, prayForRequest, report, type PrayerRequest } from '@/lib/circles';

/**
 * Prayer requests in a circle: people ask, others tap "I prayed". The person who asked is told
 * (at a few milestones) how many people prayed, and can mark the request answered.
 */
export function CircleRequests({ circleId, isOwner, isPrivate }: { circleId: string; isOwner: boolean; isPrivate: boolean }) {
  const { session } = useAuth();
  const [items, setItems] = useState<PrayerRequest[] | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(() => {
    listRequests(circleId)
      .then(setItems)
      .catch(() => setItems((x) => x ?? []));
  }, [circleId]);

  // Reload when coming back from "Ask for prayer".
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const ask = () =>
    router.push(
      session
        ? { pathname: '/circle/ask', params: { circleId, open: isPrivate ? '0' : '1' } }
        : { pathname: '/onboarding/account', params: { from: 'circles' } },
    );

  const pray = (r: PrayerRequest) => {
    if (r.prayedByMe) return;
    // Show it at once; the server confirms the count.
    setItems((list) => list?.map((x) => (x.id === r.id ? { ...x, prayedByMe: true, prayed: x.prayed + 1 } : x)) ?? null);
    prayForRequest(r.id)
      .then((res) => setItems((list) => list?.map((x) => (x.id === r.id ? { ...x, prayed: res.prayed, prayedByMe: true } : x)) ?? null))
      .catch(() => load());
  };

  const menu = (r: PrayerRequest) => {
    const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
    if (r.mine && !r.answered) {
      buttons.push({
        text: 'Mark as answered 🙌',
        onPress: () =>
          Alert.prompt
            ? Alert.prompt('Answered prayer', 'Share a short note with the circle (optional).', (note) =>
                markAnswered(r.id, note ?? '').then(load).catch(showCircleError),
              )
            : markAnswered(r.id, '').then(load).catch(showCircleError),
      });
    }
    if (r.mine || isOwner) {
      buttons.push({ text: 'Delete request', style: 'destructive', onPress: () => deleteRequest(r.id).then(load).catch(showCircleError) });
    }
    if (!r.mine) {
      buttons.push({
        text: 'Report request',
        onPress: () =>
          report({ requestId: r.id }, 'request')
            .then(() => {
              setItems((list) => list?.filter((x) => x.id !== r.id) ?? null);
              Alert.alert('Thank you', 'The request is hidden for you and will be reviewed within 24 hours.');
            })
            .catch(showCircleError),
      });
      if (session) {
        buttons.push({
          text: r.anonymous ? 'Block this person' : `Block ${r.authorName}`,
          style: 'destructive',
          onPress: () =>
            Alert.alert('Block this person?', "You won't see their requests or comments in any circle.", [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Block', style: 'destructive', onPress: () => blockUser(r.authorId).then(load).catch(showCircleError) },
            ]),
        });
      }
    }
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Prayer request', undefined, buttons);
  };

  const visible = showAll ? (items ?? []) : (items ?? []).slice(0, 5);

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.head}>
        <Txt variant="label">Prayer requests</Txt>
        <Pressable accessibilityRole="button" onPress={ask} style={styles.askLink} hitSlop={8}>
          <Txt variant="small" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>+ Ask for prayer</Txt>
        </Pressable>
      </View>

      {items && items.length === 0 ? (
        <View style={styles.empty}>
          <Txt variant="small" color={Colors.inkSoft}>
            No requests yet. Share what you&apos;d like prayer for, and everyone in this circle can pray for you.
          </Txt>
          <Button title="Ask for prayer" small onPress={ask} />
        </View>
      ) : null}

      {visible.map((r) => (
        <View key={r.id} style={[styles.card, r.answered && styles.answered]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={styles.avatar}>
              <Txt variant="caption" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>
                {r.anonymous ? '?' : (r.authorName || '?').slice(0, 1).toUpperCase()}
              </Txt>
            </View>
            <Txt variant="label" style={{ flex: 1 }} numberOfLines={1}>
              {r.mine ? 'You' : r.authorName} <Txt variant="caption" color={Colors.brown}>· {timeAgo(r.createdAt)}</Txt>
            </Txt>
            <Pressable accessibilityRole="button" accessibilityLabel="Request options" onPress={() => menu(r)} hitSlop={10} style={styles.dots}>
              <Txt color={Colors.brown} style={{ fontSize: 18, lineHeight: 20 }}>⋯</Txt>
            </Pressable>
          </View>
          <Txt>{r.body}</Txt>
          {r.answered ? (
            <View style={styles.answerBox}>
              <Txt variant="small" style={{ fontFamily: Fonts.sansBold }}>🙌 Answered</Txt>
              {r.answerNote ? <Txt variant="small">{r.answerNote}</Txt> : null}
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {r.mine ? (
              <Txt variant="small" color={Colors.brown}>
                {r.prayed === 0 ? 'No one has prayed yet' : r.prayed === 1 ? '1 person prayed for you' : `${r.prayed} people prayed for you`}
              </Txt>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: r.prayedByMe }}
                accessibilityLabel={r.prayedByMe ? `You prayed. ${r.prayed} prayed` : `I prayed. ${r.prayed} prayed so far`}
                onPress={() => pray(r)}
                style={[styles.pray, r.prayedByMe && styles.prayed]}>
                <Txt variant="small" color={r.prayedByMe ? Colors.moon : Colors.night} style={{ fontFamily: Fonts.sansBold }}>
                  {r.prayedByMe ? `🙏 Prayed · ${r.prayed}` : `🙏 I prayed${r.prayed ? ` · ${r.prayed}` : ''}`}
                </Txt>
              </Pressable>
            )}
          </View>
        </View>
      ))}

      {items && items.length > 5 && !showAll ? (
        <Button title={`Show all ${items.length} requests`} kind="secondary" small onPress={() => setShowAll(true)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  askLink: { minHeight: 36, justifyContent: 'center' },
  empty: { backgroundColor: Colors.paper, borderColor: Colors.border, borderWidth: 1, borderRadius: 18, padding: 14, gap: 10 },
  card: { backgroundColor: Colors.paper, borderColor: Colors.border, borderWidth: 1, borderRadius: 18, padding: 14, gap: 8 },
  answered: { borderColor: '#C9B37A' },
  answerBox: { backgroundColor: Colors.selectedBg, borderRadius: 12, padding: 10, gap: 2 },
  avatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.selectedBg, alignItems: 'center', justifyContent: 'center' },
  dots: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  pray: { borderRadius: 16, borderWidth: 1, borderColor: Colors.night, paddingHorizontal: 14, paddingVertical: 8, minHeight: 36, justifyContent: 'center' },
  prayed: { backgroundColor: Colors.night },
});
