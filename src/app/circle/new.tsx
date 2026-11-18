import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { showCircleError } from '@/components/circle-bits';
import { Button, Card, Field, Screen, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { useFamily } from '@/lib/family';
import { INVITE_BASE } from '@/lib/api';
import { agreedToGuidelines, agreeToGuidelines, createCircle, listCircles, rememberJoined } from '@/lib/circles';
import { useStore } from '@/lib/store';

const IDEAS = ['Our family', 'Small group', 'Praying for Mum', 'Church youth', 'Exam week'];

const WHO = [
  { id: 'family', icon: '🏠', label: 'My family', sub: 'Parents, children, brothers and sisters', idea: 'Our family' },
  { id: 'friends', icon: '👥', label: 'Friends or a small group', idea: 'Small group' },
  { id: 'church', icon: '⛪', label: 'My church', idea: 'Church prayer' },
  { id: 'someone', icon: '🕯', label: 'Someone who needs prayer', sub: 'Like "Praying for Grandpa"', idea: '' },
] as const;

export default function NewCircle() {
  const { profile } = useStore();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  // who the circle is for; a family is offered Joanna Family first
  const [who, setWho] = useState<string | null>(null);
  const [familyCircle, setFamilyCircle] = useState(false);
  const { family } = useFamily();
  const showForm = !!who && (who !== 'family' || familyCircle);

  const create = async () => {
    if (!agreed && !(await agreedToGuidelines())) return;
    setBusy(true);
    try {
      await agreeToGuidelines();
      const res = await createCircle(title.trim(), description.trim(), profile.name);
      listCircles().then((d) => rememberJoined(d.mine)).catch(() => {});
      const url = `${INVITE_BASE}/c/${res.inviteCode}`;
      router.replace({ pathname: '/circle/[id]', params: { id: res.id } });
      // Offer the invite link straight away.
      setTimeout(() => {
        Share.share({
          message: `Join our prayer circle "${title.trim()}" on Joanna. We pray for this every night 🙏 ${url}\n\nOr open Joanna, tap "Have an invite code?" on the Circles tab, and enter ${res.inviteCode}`,
        }).catch(() => {});
      }, 600);
    } catch (e) {
      showCircleError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Txt variant="subheading">Start a prayer circle</Txt>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt color={Colors.brown}>Cancel</Txt>
        </Pressable>
      </View>
      <Txt variant="small" color={Colors.inkSoft}>
        A private circle for the people you invite. Everyone in it prays each night, and Joanna includes the circle in their bedtime prayer. You can pin a verse and post updates.
      </Txt>

      <View style={{ gap: 8 }}>
        <Txt variant="label">Who is this circle for?</Txt>
        {WHO.map((w) => (
          <View key={w.id} style={{ gap: 8 }}>
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ selected: who === w.id }}
              onPress={() => {
                setWho(w.id);
                setFamilyCircle(false);
                if (w.idea && !title) setTitle(w.idea);
              }}
              style={[styles.who, who === w.id && styles.whoOn]}>
              <Txt style={{ fontSize: 20 }}>{w.icon}</Txt>
              <View style={{ flex: 1 }}>
                <Txt style={{ fontFamily: Fonts.sansBold }}>{w.label}</Txt>
                {'sub' in w && w.sub ? <Txt variant="caption" color={Colors.brown}>{w.sub}</Txt> : null}
              </View>
            </Pressable>
            {who === 'family' && w.id === 'family' && !familyCircle ? (
              <View style={styles.hint}>
                <Txt style={{ fontFamily: Fonts.sansBold }}>{family ? `You're in ${family.name}` : 'Try Joanna Family instead?'}</Txt>
                <Txt variant="small" color={Colors.brown}>
                  Each person keeps their own nightly prayer, with everyone in the family named in it. You&apos;ll see who prayed tonight and get &ldquo;Mum prayed for you&rdquo;.
                </Txt>
                <Button
                  title={family ? 'Open my family' : 'Create a Joanna Family'}
                  small
                  onPress={() => router.replace((family ? '/family' : '/family-new') as never)}
                />
                <Pressable accessibilityRole="button" onPress={() => setFamilyCircle(true)} style={{ minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt variant="small" color={Colors.brown} style={{ fontFamily: Fonts.sansBold }}>No, make a family circle</Txt>
                </Pressable>
              </View>
            ) : null}
          </View>
        ))}
      </View>

      {showForm ? (
      <>
      <Field label="Name" value={title} onChangeText={setTitle} placeholder="Praying for Grandpa" maxLength={60} autoCapitalize="sentences" />
      <View style={styles.ideas}>
        {IDEAS.map((i) => (
          <Pressable key={i} accessibilityRole="button" onPress={() => setTitle(i)} style={styles.idea}>
            <Txt variant="caption">{i}</Txt>
          </Pressable>
        ))}
      </View>
      <Field
        label="What are we praying for? (optional)"
        value={description}
        onChangeText={setDescription}
        placeholder="Grandpa's heart surgery and recovery, and strength for Grandma."
        multiline
        maxLength={300}
      />

      <Card>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed(!agreed)} style={styles.check}>
          <View style={[styles.box, agreed && styles.boxOn]}>{agreed ? <Txt color={Colors.moon} style={{ fontSize: 14 }}>✓</Txt> : null}</View>
          <Txt variant="small" style={{ flex: 1 }}>
            I&apos;ll keep this circle kind and prayerful, and follow the{' '}
            <Txt variant="small" color={Colors.night} style={{ textDecorationLine: 'underline' }} onPress={() => router.push('/circle/guidelines' as never)}>
              community guidelines
            </Txt>
            . Posts can be reported and removed.
          </Txt>
        </Pressable>
      </Card>

      <Button title="Create circle" loading={busy} disabled={title.trim().length < 3 || !agreed} onPress={create} />
      </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: -6 },
  idea: { borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, minHeight: 36, justifyContent: 'center' },
  check: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', minHeight: 44 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: Colors.borderStrong, backgroundColor: Colors.paper, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, minHeight: 52 },
  whoOn: { borderWidth: 2, borderColor: Colors.night, backgroundColor: Colors.selectedBg },
  hint: { gap: 8, borderRadius: 16, padding: 14, backgroundColor: '#f8ecd3', borderWidth: 1, borderColor: '#e3c98e' },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: Colors.night, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  boxOn: { backgroundColor: Colors.night },
});
