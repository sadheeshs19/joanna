import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, View } from 'react-native';

import { showCircleError } from '@/components/circle-bits';
import { Button, Card, Chip, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import {
  answerFamilyRequest,
  FAMILY_RELATIONS,
  familyInviteMessage,
  leaveFamily,
  removeFamilyRequest,
  setRelation,
  useFamily,
  type Family,
  type FamilyMemberView,
  type FamilyRequest,
} from '@/lib/family';

const GOLD = '#e6c06c';
const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '');

/** Top of the Family tab: start or join a Joanna Family, or see yours. */
export function FamilySection() {
  const { session } = useAuth();
  const { family } = useFamily();
  if (!session || !family) return <FamilyInvite signedIn={!!session} />;
  return <YourFamily family={family} />;
}

/** The gold card that offers Joanna Family, at the top of the Family tab. */
export function FamilyInvite({ signedIn }: { signedIn: boolean }) {
  const start = () => router.push(signedIn ? ('/family-new' as never) : { pathname: '/onboarding/account', params: { from: 'circles' } });
  return (
    <View style={styles.gold}>
      <View style={styles.newTag}>
        <Txt variant="caption" color={Colors.moon} style={{ fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 0.5 }}>NEW</Txt>
      </View>
      <Txt variant="caption" color="#9a6b28" style={{ fontFamily: Fonts.sansBold, letterSpacing: 0.6 }}>JOANNA FAMILY</Txt>
      <Txt style={styles.goldTitle}>Pray for each other, every night</Txt>
      <Txt variant="small" color={Colors.brown}>
        Invite your family, wherever they live. Everyone is named in each other&apos;s prayer, and you&apos;ll know when they&apos;ve prayed for you.
      </Txt>
      <Button title={signedIn ? 'Create your family' : 'Sign in to start your family'} small onPress={start} style={{ marginTop: 8 }} />
      <Pressable accessibilityRole="button" onPress={() => router.push(signedIn ? ('/family-code' as never) : { pathname: '/onboarding/account', params: { from: 'circles' } })} style={{ minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
        <Txt variant="small" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>Have a family code? Join a family</Txt>
      </Pressable>
    </View>
  );
}

function YourFamily({ family }: { family: Family }) {
  const [editing, setEditing] = useState<FamilyMemberView | null>(null);
  const me = family.members.find((m) => m.isMe);
  const prayed = family.members.filter((m) => m.prayedTonight).length;
  const open = family.requests.filter((r) => r.status === 'open');
  const answered = family.requests.filter((r) => r.status === 'answered');

  const invite = () => Share.share({ message: familyInviteMessage(family, me?.name ?? '') }).catch(() => {});
  const leave = () =>
    Alert.alert(`Leave ${family.name}?`, 'You will stop being named in their prayers, and they in yours. You can join again with the code.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => leaveFamily().catch((e) => showCircleError(e)) },
    ]);

  return (
    <View style={{ gap: 14 }}>
      <Txt variant="small" color={Colors.brown}>
        {family.name} · {family.members.length} {family.members.length === 1 ? 'person' : 'people'}
      </Txt>

      {/* who has prayed tonight */}
      <View style={styles.darkWrap}>
        <LinearGradient colors={['#4A3A2E', '#1A1411']} style={styles.dark}>
          <View style={styles.rowBetween}>
            <Txt variant="caption" color="#d6b46c" style={{ fontFamily: Fonts.sansBold, letterSpacing: 0.8 }}>TONIGHT</Txt>
            <Txt variant="caption" color={Colors.moonMuted} style={{ fontFamily: Fonts.sansBold }}>
              {prayed} of {family.members.length} prayed
            </Txt>
          </View>
          <View style={styles.people}>
            {family.members.map((m) => (
              <Pressable
                key={m.id}
                accessibilityRole="button"
                accessibilityLabel={`${m.isMe ? 'You' : m.name}${m.relation ? `, your ${m.relation}` : ''}. ${m.prayedTonight ? `Prayed at ${time(m.prayedAt)}` : 'Not yet tonight'}${m.isMe ? '' : '. Tap to say how they are related to you'}`}
                disabled={m.isMe}
                onPress={() => setEditing(m)}
                style={styles.person}>
                <View style={[styles.av, m.prayedTonight && styles.avOn]}>
                  <Txt style={{ fontFamily: Fonts.sansBold, fontSize: 18 }} color={m.prayedTonight ? '#1A1411' : Colors.moon}>
                    {m.name.slice(0, 1).toUpperCase()}
                  </Txt>
                  {m.prayedTonight ? (
                    <View style={styles.tick}>
                      <Txt style={{ color: '#fff', fontSize: 10, fontFamily: Fonts.sansBold }}>✓</Txt>
                    </View>
                  ) : null}
                </View>
                <Txt variant="caption" color={Colors.moon} style={{ fontFamily: Fonts.sansBold }} numberOfLines={1}>
                  {m.isMe ? 'You' : m.name}
                </Txt>
                <Txt variant="caption" color={Colors.moonSoft} style={{ fontSize: 11 }} numberOfLines={1}>
                  {m.prayedTonight ? time(m.prayedAt) : m.relation && !m.isMe ? m.relation : 'not yet'}
                </Txt>
              </Pressable>
            ))}
          </View>
          <View style={styles.streak}>
            <Txt variant="small" color={Colors.moonMuted}>
              {family.streak >= 2 ? (
                <>
                  🕯 Your family has prayed <Txt variant="small" color="#f1d48e" style={{ fontFamily: Fonts.sansBold }}>{family.streak} nights</Txt> in a row
                </>
              ) : family.members.length < 2 ? (
                'Invite your family: they will appear here when they join.'
              ) : (
                '🕯 Pray tonight to start your family’s streak'
              )}
            </Txt>
          </View>
        </LinearGradient>
      </View>

      {editing ? (
        <Card>
          <Txt variant="label">{editing.name} is your…</Txt>
          <Txt variant="caption" color={Colors.brown}>So Joanna names them the right way in your prayer.</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {FAMILY_RELATIONS.map((r) => (
              <Chip
                key={r}
                label={r}
                selected={editing.relation === r}
                onPress={() => {
                  setEditing(null);
                  setRelation(editing.id, r).catch((e) => showCircleError(e));
                }}
              />
            ))}
          </View>
          <Button title="Cancel" kind="secondary" small onPress={() => setEditing(null)} />
        </Card>
      ) : null}

      {/* family requests */}
      <View style={styles.rowBetween}>
        <Txt variant="subheading">Family requests</Txt>
        <Pressable accessibilityRole="button" onPress={() => router.push('/family-request' as never)} hitSlop={8} style={{ minHeight: 36, justifyContent: 'center' }}>
          <Txt variant="small" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>＋ Add</Txt>
        </Pressable>
      </View>
      {open.length + answered.length === 0 ? (
        <Card>
          <Txt variant="small" color={Colors.brown}>
            Something the whole family should pray for? Add it here and it goes into everyone&apos;s bedtime prayer tonight.
          </Txt>
          <Button title="Ask the family to pray" small onPress={() => router.push('/family-request' as never)} />
        </Card>
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {[...open, ...answered].map((r, i) => (
            <RequestRow key={r.id} r={r} first={i === 0} />
          ))}
        </Card>
      )}

      <Button title="Invite to the family" kind="secondary" onPress={invite} />
      <Pressable accessibilityRole="button" onPress={leave} style={{ minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
        <Txt variant="caption" color={Colors.brown}>Leave {family.name}</Txt>
      </Pressable>
    </View>
  );
}

function RequestRow({ r, first }: { r: FamilyRequest; first: boolean }) {
  const done = r.status === 'answered';
  const manage = () =>
    Alert.alert(r.title, done ? 'Remove this from the family list?' : 'Has God answered this prayer?', [
      ...(done
        ? []
        : [{ text: 'Answered 🙌', onPress: () => answerFamilyRequest(r.id).catch((e) => showCircleError(e)) }]),
      { text: 'Remove', style: 'destructive' as const, onPress: () => removeFamilyRequest(r.id).catch((e) => showCircleError(e)) },
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  const who = r.prayedBy.length;
  return (
    <Pressable accessibilityRole={r.mine ? 'button' : undefined} disabled={!r.mine} onPress={manage} style={[styles.req, !first && styles.reqLine]}>
      <View style={[styles.reqIcon, done && { backgroundColor: Colors.answeredBg }]}>
        <Txt>{done ? '✓' : '🙏'}</Txt>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={{ fontFamily: Fonts.sansBold }} color={done ? Colors.answeredInk : Colors.ink}>{r.title}</Txt>
        <Txt variant="caption" color={Colors.brown}>
          {done
            ? `Answered${r.answeredAt ? ` on ${new Date(r.answeredAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''} · ${who} prayed`
            : `From ${r.mine ? 'you' : r.authorName}${r.until ? ` · until ${new Date(`${r.until}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''}${who ? ` · ${who} prayed` : ''}`}
        </Txt>
        {r.mine && !done ? <Txt variant="caption" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>Tap when it&apos;s answered</Txt> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  gold: { borderRadius: 22, padding: 16, gap: 6, backgroundColor: '#f8ecd3', borderWidth: 1, borderColor: '#e3c98e' },
  goldTitle: { fontFamily: Fonts.serifMedium, fontSize: 20, lineHeight: 26, color: Colors.ink },
  newTag: { position: 'absolute', top: 14, right: 14, backgroundColor: Colors.night, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  darkWrap: { borderRadius: 24, shadowColor: '#1A1411', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  dark: { borderRadius: 24, padding: 18, gap: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  people: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around', rowGap: 12, marginVertical: 12 },
  person: { alignItems: 'center', gap: 4, width: 68 },
  av: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#4a5175', alignItems: 'center', justifyContent: 'center' },
  avOn: { backgroundColor: GOLD, shadowColor: '#ffc86e', shadowOpacity: 0.7, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
  tick: { position: 'absolute', right: -3, bottom: -3, width: 20, height: 20, borderRadius: 10, backgroundColor: '#3E7D5A', borderWidth: 2, borderColor: '#1A1411', alignItems: 'center', justifyContent: 'center' },
  streak: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.12)', paddingTop: 12 },
  req: { flexDirection: 'row', gap: 12, paddingVertical: 12, alignItems: 'flex-start' },
  reqLine: { borderTopWidth: 1, borderTopColor: Colors.border },
  mini: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#d9d2e8', borderWidth: 2, borderColor: '#f8ecd3', alignItems: 'center', justifyContent: 'center' },
  circlesFamily: { borderRadius: 22, backgroundColor: '#2B231D', padding: 18, gap: 14, shadowColor: '#1A1411', shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
  circlesKicker: { fontFamily: Fonts.sansBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.8 },
  circlesTitle: { fontFamily: Fonts.serifMedium, fontSize: 22, lineHeight: 28 },
  circlesAv: { width: 34, height: 34, borderRadius: 17, backgroundColor: Colors.nightRaised, borderWidth: 2, borderColor: '#2B231D', alignItems: 'center', justifyContent: 'center' },
  circlesFoot: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  reqIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.selectedBg, alignItems: 'center', justifyContent: 'center' },
});

/** On the Circles tab: your family at a glance with one Open button, or the offer to start one. */
export function FamilyCircleCard() {
  const { session } = useAuth();
  const { family } = useFamily();
  if (!session || !family) return <FamilyStartCard signedIn={!!session} />;
  const prayed = family.members.filter((m) => m.prayedTonight).length;
  const latest = family.requests.find((r) => r.status === 'open');
  const line = latest
    ? `${latest.mine ? 'You' : latest.authorName} asked the family to pray: ${latest.title}`
    : family.streak >= 2
      ? `${family.streak} nights praying together`
      : 'Pray for each other tonight.';
  const open = () => router.push('/family' as never);
  return (
    <View style={styles.circlesFamily}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Your family, ${family.name}. ${prayed} of ${family.members.length} prayed tonight. ${line}`}
        accessibilityHint="Opens the Family tab"
        onPress={open}
        style={{ gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Txt color={Colors.goldOnDark} style={styles.circlesKicker}>JOANNA FAMILY</Txt>
          <Txt style={styles.circlesTitle} color={Colors.moon} numberOfLines={2}>{family.name}</Txt>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flexDirection: 'row' }}>
            {family.members.slice(0, 5).map((m, i) => (
              <View key={m.id} style={[styles.circlesAv, m.prayedTonight && { backgroundColor: GOLD }, i > 0 && { marginLeft: -8 }]}>
                <Txt style={{ fontFamily: Fonts.sansBold, fontSize: 13, lineHeight: 17 }} color={m.prayedTonight ? Colors.onGold : Colors.moonSoft}>
                  {m.name.slice(0, 1).toUpperCase()}
                </Txt>
              </View>
            ))}
          </View>
          <Txt color={Colors.moon} style={{ fontFamily: Fonts.sansBold, fontSize: 15, lineHeight: 20 }}>
            {prayed} of {family.members.length} prayed tonight
          </Txt>
        </View>
      </Pressable>
      <View style={styles.circlesFoot}>
        <Txt color={Colors.moonSoft} style={{ flex: 1, fontSize: 15, lineHeight: 21 }} numberOfLines={3}>{line}</Txt>
        <Button title="Open" kind="gold" small onPress={open} accessibilityLabel={`Open ${family.name}`} style={{ paddingHorizontal: 22 }} />
      </View>
    </View>
  );
}

/** On the Circles tab, before there is a family: what Joanna Family is, and one button to start. */
function FamilyStartCard({ signedIn }: { signedIn: boolean }) {
  const start = () => router.push(signedIn ? ('/family-new' as never) : { pathname: '/onboarding/account', params: { from: 'circles' } });
  const join = () => router.push(signedIn ? ('/family-code' as never) : { pathname: '/onboarding/account', params: { from: 'circles' } });
  return (
    <View style={[styles.circlesFamily, { gap: 10 }]}>
      <Txt color={Colors.goldOnDark} style={styles.circlesKicker}>JOANNA FAMILY</Txt>
      <Txt style={styles.circlesTitle} color={Colors.moon}>Pray for each other, every night</Txt>
      <Txt color={Colors.moonSoft} style={{ fontSize: 15, lineHeight: 21 }}>
        Invite your family, wherever they live. Everyone is named in each other&apos;s prayer.
      </Txt>
      <Button title={signedIn ? 'Create your family' : 'Sign in to start your family'} kind="gold" small onPress={start} style={{ marginTop: 4 }} />
      <Pressable accessibilityRole="button" onPress={join} hitSlop={4} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Txt color={Colors.goldOnDark} style={{ fontFamily: Fonts.sansBold, fontSize: 14, lineHeight: 20 }}>Have a family code? Join a family</Txt>
      </Pressable>
    </View>
  );
}
