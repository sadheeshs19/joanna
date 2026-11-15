import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CircleIcon, countLine, showCircleError, timeAgo } from '@/components/circle-bits';
import { CirclePrayer } from '@/components/circle-prayer';
import { Button, Card, Txt } from '@/components/ui';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { INVITE_BASE } from '@/lib/api';
import {
  agreedToGuidelines,
  agreeToGuidelines,
  blockUser,
  deleteCircle,
  deleteComment,
  getCircle,
  leaveCircle,
  listCircles,
  postComment,
  prayingWith,
  rememberJoined,
  report,
  setPrayingWith,
  toggleAmen,
  updateCircle,
  type CircleComment,
  type CircleDetail,
} from '@/lib/circles';
import { nowAccess } from '@/lib/access';
import { usePurchases } from '@/lib/purchases';
import { useStore } from '@/lib/store';


/** Ask once before the first post: what is welcome, and that posts can be reported. */
function confirmGuidelines(): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      'Circle guidelines',
      'Keep every word kind and prayerful. No insults, hate, sexual content, links, selling, or personal details like phone numbers. Posts can be reported, are checked, and may be removed. People who break the guidelines can be blocked from posting.',
      [
        { text: 'Read more', onPress: () => { router.push({ pathname: '/circle/guidelines' as never }); resolve(false); } },
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'I agree', onPress: () => { agreeToGuidelines(); resolve(true); } },
      ],
    );
  });
}

export default function CircleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile } = useStore();
  const { isPremium } = usePurchases();
  const [c, setC] = useState<CircleDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [praying, setPraying] = useState(false);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [updateDraft, setUpdateDraft] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await getCircle(id);
      setC(d);
      setError(null);
      setPraying((await prayingWith()).some((x) => x.id === d.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This circle could not load.');
    }
  }, [id]);

  // Reload when coming back (for example from the verse picker).
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const refreshMine = () => listCircles().then((d) => rememberJoined(d.mine)).catch(() => {});

  if (!c) {
    return (
      <SafeAreaView style={styles.root}>
        <TopBar />
        {error ? (
          <Card style={{ margin: Space.xl }}>
            <Txt variant="small" color={Colors.brown}>{error}</Txt>
            <Button title="Try again" small kind="secondary" onPress={load} />
          </Card>
        ) : (
          <ActivityIndicator color={Colors.night} style={{ marginTop: 60 }} />
        )}
      </SafeAreaView>
    );
  }

  const isPrivate = c.kind === 'private';
  const inviteUrl = c.inviteCode ? `${INVITE_BASE}/c/${c.inviteCode}` : null;

  const invite = () =>
    inviteUrl &&
    Share.share({
      message: `Join our prayer circle "${c.title}" on Joanna. We pray for this every night 🙏 ${inviteUrl}\n\nOr open Joanna, tap "Have an invite code?" on the Circles tab, and enter ${c.inviteCode}`,
    });

  const prayNow = () => {
    const situation = `Praying together with the "${c.title}" prayer circle: ${c.description}${c.verse ? ` (${c.verse.ref})` : ''}`;
    // Premium, or the one free "Pray now" of the day.
    if (nowAccess(profile, isPremium) !== 'locked') router.push({ pathname: '/player', params: { kind: 'now', situation } });
    else router.push({ pathname: '/onboarding/paywall', params: { from: 'app' } });
  };

  const toggleTonight = async () => {
    await setPrayingWith(c, !praying);
    setPraying(!praying);
  };

  const shareVerse = () => c.verse && router.push({ pathname: '/share-verse', params: { text: c.verse.text, ref: c.verse.ref } });

  const pickVerse = () => router.push({ pathname: '/verse-picker', params: { circleId: c.id, about: `${c.title}. ${c.description}` } });

  const saveUpdate = async () => {
    const text = (updateDraft ?? '').trim();
    try {
      await updateCircle(c.id, { update: text || null });
      setUpdateDraft(null);
      load();
    } catch (e) {
      showCircleError(e);
    }
  };

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    if (!(await agreedToGuidelines()) && !(await confirmGuidelines())) return;
    setPosting(true);
    try {
      await postComment(c.id, body, profile.name);
      setDraft('');
      await load();
    } catch (e) {
      showCircleError(e);
    } finally {
      setPosting(false);
    }
  };

  const amen = async (cm: CircleComment) => {
    // Show the change at once; the server confirms it.
    setC({ ...c, comments: c.comments.map((x) => (x.id === cm.id ? { ...x, amenByMe: !x.amenByMe, amens: x.amens + (x.amenByMe ? -1 : 1) } : x)) });
    toggleAmen(cm.id).catch(() => load());
  };

  const commentMenu = (cm: CircleComment) => {
    const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
    if (cm.mine || c.isOwner) {
      buttons.push({
        text: 'Delete comment',
        style: 'destructive',
        onPress: () => deleteComment(cm.id).then(load).catch(showCircleError),
      });
    }
    if (!cm.mine) {
      buttons.push({
        text: 'Report comment',
        onPress: () =>
          report({ commentId: cm.id }, 'comment')
            .then(() => {
              setC({ ...c, comments: c.comments.filter((x) => x.id !== cm.id) });
              Alert.alert('Thank you', 'The comment is hidden for you and will be reviewed within 24 hours.');
            })
            .catch(showCircleError),
      });
      buttons.push({
        text: `Block ${cm.authorName || 'this person'}`,
        style: 'destructive',
        onPress: () =>
          Alert.alert(`Block ${cm.authorName || 'this person'}?`, "You won't see their comments in any circle.", [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Block',
              style: 'destructive',
              onPress: () => blockUser(cm.authorId).then(load).catch(showCircleError),
            },
          ]),
      });
    }
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Comment', undefined, buttons);
  };

  const moreMenu = () => {
    const buttons: { text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }[] = [];
    if (c.isOwner) {
      buttons.push({
        text: 'Delete circle',
        style: 'destructive',
        onPress: () =>
          Alert.alert(`Delete "${c.title}"?`, 'The circle, its members and all comments are removed for everyone. This cannot be undone.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: () =>
                deleteCircle(c.id)
                  .then(refreshMine)
                  .then(() => router.back())
                  .catch(showCircleError),
            },
          ]),
      });
    } else if (isPrivate) {
      buttons.push({
        text: 'Leave circle',
        style: 'destructive',
        onPress: () =>
          leaveCircle(c.id)
            .then(refreshMine)
            .then(() => router.back())
            .catch(showCircleError),
      });
    }
    if (!c.isOwner && isPrivate) {
      buttons.push({
        text: 'Report circle',
        onPress: () =>
          report({ circleId: c.id }, 'circle')
            .then(() => Alert.alert('Thank you', 'We will review this circle within 24 hours.'))
            .catch(showCircleError),
      });
    }
    buttons.push({ text: 'Community guidelines', onPress: () => router.push({ pathname: '/circle/guidelines' as never }) });
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert(c.title, undefined, buttons);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <TopBar onMore={moreMenu} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', gap: 10 }}>
            <CircleIcon icon={c.icon} size={64} live={(c.now ?? 0) > 0} />
            <Txt variant="title" style={{ textAlign: 'center' }}>{c.title}</Txt>
            {c.description ? <Txt color={Colors.inkSoft} style={{ textAlign: 'center' }}>{c.description}</Txt> : null}
            <Txt variant="caption" color={Colors.brown} style={{ textAlign: 'center' }}>
              {[c.ownerName ? `Started by ${c.ownerName}` : null, countLine(c)].filter(Boolean).join(' · ')}
            </Txt>
          </View>

          {/* The circle's verse */}
          {c.verse ? (
            <View style={styles.verse}>
              <Txt variant="caption" color={Colors.moonSoft} style={styles.kicker}>{isPrivate ? 'OUR VERSE' : 'THE CIRCLE’S VERSE'}</Txt>
              <Txt variant="verse" color={Colors.moon}>&ldquo;{c.verse.text}&rdquo;</Txt>
              <Txt variant="small" color={Colors.moonSoft}>{c.verse.ref} (KJV)</Txt>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                <Button title="Share verse" kind="ghostLight" small onPress={shareVerse} style={{ flex: 1 }} />
                {c.isOwner ? <Button title="Change verse" kind="light" small onPress={pickVerse} style={{ flex: 1 }} /> : null}
              </View>
            </View>
          ) : c.isOwner ? (
            <Card>
              <Txt variant="small" color={Colors.inkSoft}>Pin a Bible verse for everyone in the circle to pray with.</Txt>
              <Button title="Choose a verse" small onPress={pickVerse} />
            </Card>
          ) : null}

          {/* The host's update */}
          {updateDraft !== null ? (
            <Card>
              <Txt variant="label">Update for the circle</Txt>
              <TextInput
                value={updateDraft}
                onChangeText={setUpdateDraft}
                multiline
                maxLength={500}
                placeholder="For example: Mum's surgery is Thursday morning. Thank you for praying."
                placeholderTextColor="#8C7A64"
                style={styles.input}
                accessibilityLabel="Update for the circle"
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button title="Cancel" kind="secondary" small onPress={() => setUpdateDraft(null)} style={{ flex: 1 }} />
                <Button title={updateDraft.trim() ? 'Post update' : 'Remove update'} small onPress={saveUpdate} style={{ flex: 1 }} />
              </View>
            </Card>
          ) : c.update ? (
            <Card>
              <Txt variant="caption" color={Colors.brown} style={styles.kickerDark}>UPDATE · {timeAgo(c.update.at)}</Txt>
              <Txt>{c.update.text}</Txt>
              {c.isOwner ? <Button title="Change update" kind="secondary" small onPress={() => setUpdateDraft(c.update?.text ?? '')} /> : null}
            </Card>
          ) : c.isOwner ? (
            <Button title="Post an update" kind="secondary" small onPress={() => setUpdateDraft('')} />
          ) : null}

          {/* Tonight's spoken prayer for the circle */}
          <CirclePrayer circleId={c.id} title={c.title} onPrayed={load} />

          {/* Praying */}
          <View style={{ gap: 10 }}>
            {isPrivate ? (
              <Txt variant="small" color={Colors.brown} style={{ textAlign: 'center' }}>
                {c.prayedTonight ? 'You prayed with this circle tonight. ' : ''}This circle is part of your bedtime prayer each night.
              </Txt>
            ) : (
              <Button
                title={praying ? 'In my bedtime prayer ✓' : 'Add to my bedtime prayer'}
                kind={praying ? 'answered' : 'primary'}
                onPress={toggleTonight}
                accessibilityLabel={praying ? 'In my bedtime prayer. Tap to remove' : 'Add to my bedtime prayer'}
              />
            )}
            <Button title="Pray for this now" kind="secondary" onPress={prayNow} />
            {c.isOwner && inviteUrl ? (
              <View style={{ gap: 6 }}>
                <Button title="Invite people" kind="secondary" onPress={invite} />
                <Txt variant="small" color={Colors.brown} style={{ textAlign: 'center' }} selectable>
                  Invite code: <Txt variant="small" style={{ fontFamily: Fonts.sansBold, letterSpacing: 2 }} selectable>{c.inviteCode}</Txt>
                </Txt>
              </View>
            ) : null}
          </View>

          {/* Comments, in private circles */}
          {isPrivate ? (
            <View style={{ gap: 10 }}>
              <Txt variant="label">Encouragement</Txt>
              <View style={styles.composer}>
                <TextInput
                  value={draft}
                  onChangeText={setDraft}
                  multiline
                  maxLength={500}
                  placeholder="Write a prayer or a kind word…"
                  placeholderTextColor="#8C7A64"
                  style={[styles.input, { flex: 1, minHeight: 48 }]}
                  accessibilityLabel="Write a comment"
                />
                <Button title="Post" small loading={posting} disabled={!draft.trim()} onPress={send} />
              </View>
              {c.comments.length === 0 ? (
                <Txt variant="small" color={Colors.brown}>No comments yet. Be the first to encourage everyone.</Txt>
              ) : null}
              {c.comments.map((cm) => (
                <View key={cm.id} style={styles.comment}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={styles.avatar}>
                      <Txt variant="caption" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>{(cm.authorName || '?').slice(0, 1).toUpperCase()}</Txt>
                    </View>
                    <Txt variant="label" style={{ flex: 1 }} numberOfLines={1}>
                      {cm.authorName || 'Someone'} <Txt variant="caption" color={Colors.brown}>· {timeAgo(cm.createdAt)}</Txt>
                    </Txt>
                    <Pressable accessibilityRole="button" accessibilityLabel="Comment options: report, block or delete" onPress={() => commentMenu(cm)} hitSlop={10} style={styles.dots}>
                      <Txt color={Colors.brown} style={{ fontSize: 18, lineHeight: 20 }}>⋯</Txt>
                    </Pressable>
                  </View>
                  <Txt>{cm.body}</Txt>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: cm.amenByMe }}
                    accessibilityLabel={`Amen, ${cm.amens}`}
                    onPress={() => amen(cm)}
                    style={[styles.amen, cm.amenByMe && styles.amenOn]}>
                    <Txt variant="caption" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>
                      🙏 Amen{cm.amens ? ` · ${cm.amens}` : ''}
                    </Txt>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function TopBar({ onMore }: { onMore?: () => void }) {
  return (
    <View style={styles.top}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/circles' as never))} style={styles.round}>
        <Txt style={{ fontSize: 20 }}>‹</Txt>
      </Pressable>
      {onMore ? (
        <Pressable accessibilityRole="button" accessibilityLabel="More options" onPress={onMore} style={styles.round}>
          <Txt style={{ fontSize: 18, lineHeight: 20 }}>⋯</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.parchment },
  inner: { paddingHorizontal: Space.xl, paddingBottom: Space.huge * 3, gap: Space.xl },
  top: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: Space.xl, paddingVertical: Space.sm },
  round: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: Colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  verse: { backgroundColor: Colors.night, borderRadius: Radius.xl, padding: Space.xl, gap: 8 },
  kicker: { fontFamily: Fonts.sansBold, letterSpacing: 0.6 },
  kickerDark: { fontFamily: Fonts.sansBold, letterSpacing: 0.6 },
  input: {
    minHeight: 76,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.paper,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    fontFamily: Fonts.sans,
    fontSize: 15,
    color: Colors.ink,
    textAlignVertical: 'top',
  },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  comment: { backgroundColor: Colors.paper, borderColor: Colors.border, borderWidth: 1, borderRadius: 18, padding: 14, gap: 8 },
  avatar: { width: 28, height: 28, borderRadius: 14, backgroundColor: Colors.selectedBg, alignItems: 'center', justifyContent: 'center' },
  dots: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  amen: { alignSelf: 'flex-start', borderRadius: 14, borderWidth: 1, borderColor: Colors.borderStrong, paddingHorizontal: 12, paddingVertical: 6, minHeight: 32, justifyContent: 'center' },
  amenOn: { backgroundColor: Colors.selectedBg, borderColor: Colors.night },
});
