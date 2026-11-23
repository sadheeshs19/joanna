import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useRef, useState } from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AgePicker } from '@/components/age-picker';
import { Button, Card, Chip, Field, Screen, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { SITE_URL } from '@/lib/api';
import { getPreviewDay } from '@/lib/api';
import { PREVIEW_DAYS, savePreviewDay } from '@/lib/preview';
import { christmasIconOn, iconSwitchSupported, isChristmasSeason, setChristmasIcon } from '@/lib/christmas';
import { useAuth } from '@/lib/auth';
import { INTENTIONS, LANGUAGES, TRADITIONS } from '@/lib/options';
import { freeSeasonTonight } from '@/lib/access';
import { usePurchases } from '@/lib/purchases';
import { rateJoanna, shareJoanna } from '@/lib/review';
import { replayTour } from '@/components/welcome-tour';
import { scheduleDailyReminders } from '@/lib/reminders';
import { useStore } from '@/lib/store';
import type { VoiceChoice } from '@/lib/types';

const HOURS = [5, 6, 7, 8, 9];
const VOICES: { id: VoiceChoice; label: string; about: string }[] = [
  { id: 'joanna', label: 'Joanna', about: 'warm' },
  { id: 'samuel', label: 'Samuel', about: 'calm' },
  { id: 'grace', label: 'Grace', about: 'gentle' },
];

export default function Settings() {
  const { profile, updateProfile, reset } = useStore();
  const { isPremium, restore } = usePurchases();
  const auth = useAuth();
  const [xmasIcon, setXmasIcon] = useState(christmasIconOn);
  // Tap the version seven times to show the date preview (for testing seasonal looks).
  const taps = useRef(0);
  const [showPreview, setShowPreview] = useState(!!getPreviewDay());
  const [preview, setPreview] = useState(getPreviewDay());
  const choosePreview = async (day: string | null) => {
    await savePreviewDay(day);
    setPreview(day);
    Alert.alert(day ? 'Preview date set' : 'Preview off', day ? 'Go back to Home to see it. Prayers you start now are made for that night.' : 'Joanna is back to today.', [
      { text: 'OK', onPress: () => router.replace('/') },
    ]);
  };
  const toggleIcon = async () => {
    try {
      setXmasIcon(await setChristmasIcon(!xmasIcon));
    } catch {
      Alert.alert('Could not change the icon', 'Please try again.');
    }
  };

  const confirmDelete = () =>
    Alert.alert(
      'Delete your account?',
      'Your account and the prayers saved with it will be deleted. This cannot be undone. A subscription is billed by Apple, so cancel it in your Apple ID settings if you no longer want it.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: async () => {
            try {
              await auth.deleteAccount();
              router.replace('/onboarding');
              Alert.alert('Account deleted', 'Your account and everything saved with it have been deleted.');
            } catch (e) {
              Alert.alert('Could not delete', e instanceof Error ? e.message : 'Please try again.');
            }
          },
        },
      ],
    );

  const setHour = async (h: number) => {
    updateProfile({ morningReminderHour: h });
    const ok = await scheduleDailyReminders({ ...profile, morningReminderHour: h });
    if (!ok) Alert.alert('Notifications are off', 'Turn them on in Settings to get your morning blessing.');
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Txt variant="subheading">Settings</Txt>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt color={Colors.brown}>Done</Txt>
        </Pressable>
      </View>

      <Field label="Your name" value={profile.name} onChangeText={(name) => updateProfile({ name })} autoCapitalize="words" />

      <AgePicker />

      <View style={{ gap: 10 }}>
        <Txt variant="label">What&apos;s on your heart</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {INTENTIONS.map((i) => {
            const on = profile.intentions.includes(i);
            return (
              <Chip
                key={i}
                label={i}
                selected={on}
                style={{ width: '48%' }}
                onPress={() => {
                  const next = on ? profile.intentions.filter((x) => x !== i) : [...profile.intentions, i];
                  if (next.length) updateProfile({ intentions: next });
                }}
              />
            );
          })}
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <Txt variant="label">Your tradition</Txt>
        {TRADITIONS.map((t) => (
          <Chip key={t.id} label={t.label} selected={profile.tradition === t.id} onPress={() => updateProfile({ tradition: t.id })} style={{ alignItems: 'flex-start' }} />
        ))}
      </View>

      <View style={{ gap: 10 }}>
        <Txt variant="label">Prayer language</Txt>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {LANGUAGES.map((l) => {
            const on = (profile.language ?? 'en') === l.id;
            return (
              <Pressable key={l.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => updateProfile({ language: l.id })} style={[styles.pill, on ? styles.pillOn : styles.pillOff]}>
                <Txt variant="small" style={{ fontFamily: on ? Fonts.sansBold : Fonts.sans }} color={on ? Colors.night : Colors.ink}>{l.label}</Txt>
              </Pressable>
            );
          })}
        </View>
        <Txt variant="caption" color={Colors.brown}>Your prayers are written and spoken in this language. The app&apos;s screens stay in English.</Txt>
      </View>

      <View style={{ gap: 10 }}>
        <Txt variant="label">Voice{isPremium ? '' : ' · Premium'}</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {VOICES.map((v) => (
            <Chip
              key={v.id}
              label={`${v.label} · ${v.about}`}
              selected={(profile.voice ?? 'joanna') === v.id}
              onPress={() => {
                if (v.id === 'joanna' || isPremium) updateProfile({ voice: v.id });
                else router.push({ pathname: '/onboarding/paywall', params: { from: 'app' } });
              }}
            />
          ))}
        </View>
        <Txt variant="caption" color={Colors.brown}>Tonight&apos;s prayer is read in this voice from the next prayer on.</Txt>
      </View>

      {auth.configured ? (
        <Card>
          <Txt variant="label">Account</Txt>
          {auth.session ? (
            <>
              <Txt variant="small" color={Colors.inkSoft}>Signed in{auth.email ? ` as ${auth.email}` : ''}. Your family, prayers and subscription are saved to your account.</Txt>
              <Button
                title="Sign out"
                kind="secondary"
                small
                onPress={() =>
                  Alert.alert('Sign out?', 'Your family, prayers and subscription stay saved in your account. Sign in again to bring them back.', [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Sign out',
                      onPress: async () => {
                        await auth.signOut();
                        router.replace('/onboarding');
                      },
                    },
                  ])
                }
              />
              <Button title="Delete account" kind="secondary" small onPress={confirmDelete} />
            </>
          ) : (
            <>
              <Txt variant="small" color={Colors.inkSoft}>Sign in to keep your family, prayers and subscription when you change phones.</Txt>
              <Button title="Sign in" small onPress={() => router.push({ pathname: '/onboarding/account', params: { from: 'settings' } })} />
            </>
          )}
        </Card>
      ) : null}

      <View style={{ gap: 10 }}>
        <Txt variant="label">Morning blessing reminder</Txt>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {HOURS.map((h) => {
            const on = profile.morningReminderHour === h;
            return (
              <Pressable key={h} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setHour(h)} style={[styles.pill, on ? styles.pillOn : styles.pillOff]}>
                <Txt variant="small" style={{ fontFamily: on ? Fonts.sansBold : Fonts.sans }} color={on ? Colors.night : Colors.ink}>{h}:00</Txt>
              </Pressable>
            );
          })}
        </View>
      </View>

      {iconSwitchSupported && (isChristmasSeason() || xmasIcon) ? (
        <Card>
          <Txt variant="label">App icon</Txt>
          <Txt variant="small" color={Colors.brown}>
            {xmasIcon ? 'Joanna is showing the Christmas candle. It goes back to the usual icon after 6 January.' : 'Use the Christmas candle as Joanna\u2019s icon for the season.'}
          </Txt>
          <Button title={xmasIcon ? 'Use the usual icon' : 'Use Christmas icon'} kind="secondary" small onPress={toggleIcon} />
        </Card>
      ) : null}

      <Card>
        <Txt style={{ fontFamily: Fonts.sansBold }}>{isPremium ? 'Joanna Premium is active' : freeSeasonTonight() ? 'Free plan · 24 Nights to Christmas included' : 'Free plan'}</Txt>
        {isPremium ? (
          <Button title="Manage subscription" kind="secondary" small onPress={() =>
              Linking.openURL(
                Platform.OS === 'android'
                  ? 'https://play.google.com/store/account/subscriptions?package=com.joannaprayer.app'
                  : 'https://apps.apple.com/account/subscriptions',
              )
            } />
        ) : (
          <Button title="See plans" small onPress={() => router.push({ pathname: '/onboarding/paywall', params: { from: 'app' } })} />
        )}
        <Button title="Restore purchase" kind="secondary" small onPress={async () => Alert.alert((await restore()) ? 'Restored' : 'Nothing to restore')} />
      </Card>

      <Card>
        <Txt variant="label">Love Joanna?</Txt>
        <Txt variant="small" color={Colors.brown}>Share it with someone who'd like a prayer at bedtime, or leave a rating. It helps more people find it.</Txt>
        <Button title="Share Joanna" small onPress={shareJoanna} />
        <Button title={Platform.OS === 'android' ? 'Rate on Google Play' : 'Rate on the App Store'} kind="secondary" small onPress={rateJoanna} />
        <Button title="Show the app tour again" kind="secondary" small onPress={() => { replayTour(); router.back(); }} />
      </Card>

      <Card>
        <Txt variant="small" color={Colors.inkSoft}>
          Joanna is a prayer companion, not counselling or medical care. If you are in danger or thinking of ending your life, call your local emergency number or a crisis line right away.
        </Txt>
        <Button title="Privacy policy" kind="secondary" small onPress={() => Linking.openURL(`${SITE_URL}/privacy`)} />
        <Button title="Help and support" kind="secondary" small onPress={() => Linking.openURL(`${SITE_URL}/support`)} />
      </Card>

      {showPreview ? (
        <Card>
          <Txt variant="label">Preview a date (testing)</Txt>
          <Txt variant="small" color={Colors.brown}>{preview ? `Previewing ${preview}.` : 'See Joanna as it will look on another night.'}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PREVIEW_DAYS.map((p) => (
              <Chip key={p.day} label={p.label} selected={preview === p.day} onPress={() => choosePreview(p.day)} />
            ))}
            <Chip label="Off (today)" selected={!preview} onPress={() => choosePreview(null)} />
          </View>
          <Txt variant="label">See the streak page with</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[3, 5, 7, 12, 21, 40].map((n) => (
              <Chip key={n} label={`${n} nights`} onPress={() => router.push({ pathname: '/streak', params: { demo: String(n) } })} />
            ))}
          </View>
          <Txt variant="label">Kids, recap and cards</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="Slide to pray (Mia)" onPress={() => router.push({ pathname: '/kids-start', params: { child: 'Mia', childRelation: 'Daughter' } })} />
            <Chip label="3-night recap" onPress={() => router.push('/recap' as never)} />
            <Chip label="Let it go" onPress={() => router.push('/let-go' as never)} />
            <Chip label="Who God says I am card" onPress={() => router.push({ pathname: '/share-verse', params: { ref: 'Psalm 139:14' } })} />
          </View>
        </Card>
      ) : null}

      <Button
        title="Erase my data on this phone"
        kind="secondary"
        onPress={() =>
          Alert.alert('Erase everything?', auth.session ? 'You will be signed out and your name, family and prayer requests will be removed from this phone. They stay saved in your account.' : 'Your name, family and prayer requests will be removed from this phone. This cannot be undone.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Erase',
              style: 'destructive',
              onPress: async () => {
                // Signing out also clears this phone; the account copy is kept.
                if (auth.session) await auth.signOut();
                else await reset();
                router.replace('/onboarding');
              },
            },
          ])
        }
      />

      <Pressable
        accessibilityRole="text"
        onPress={() => {
          taps.current += 1;
          if (__DEV__ && taps.current >= 7) setShowPreview(true);
        }}
        style={{ alignItems: 'center', paddingVertical: 12 }}>
        <Txt variant="caption" color={Colors.brown}>Joanna {Constants.expoConfig?.version ?? ''}</Txt>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pill: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center' },
  pillOn: { borderWidth: 2, borderColor: Colors.night, backgroundColor: Colors.selectedBg },
  pillOff: { borderWidth: 1, borderColor: Colors.borderStrong, backgroundColor: Colors.paper },
});
