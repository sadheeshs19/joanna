import { router } from 'expo-router';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Field, Screen, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { SITE_URL } from '@/lib/api';
import { usePurchases } from '@/lib/purchases';
import { scheduleDailyReminders } from '@/lib/reminders';
import { useStore } from '@/lib/store';

const HOURS = [5, 6, 7, 8, 9];

export default function Settings() {
  const { profile, updateProfile, reset } = useStore();
  const { isPremium, restore } = usePurchases();

  const setHour = async (h: number) => {
    updateProfile({ morningReminderHour: h });
    const ok = await scheduleDailyReminders(profile.name, h);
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

      <Card>
        <Txt style={{ fontFamily: Fonts.sansBold }}>{isPremium ? 'Joanna Premium is active' : 'Free plan'}</Txt>
        {isPremium ? (
          <Button title="Manage subscription" kind="secondary" small onPress={() => Linking.openURL('https://apps.apple.com/account/subscriptions')} />
        ) : (
          <Button title="See plans" small onPress={() => router.push({ pathname: '/onboarding/paywall', params: { from: 'app' } })} />
        )}
        <Button title="Restore purchase" kind="secondary" small onPress={async () => Alert.alert((await restore()) ? 'Restored' : 'Nothing to restore')} />
      </Card>

      <Card>
        <Txt variant="small" color={Colors.inkSoft}>
          Joanna is a prayer companion, not counselling or medical care. If you are in danger or thinking of ending your life, call your local emergency number or a crisis line right away.
        </Txt>
        <Button title="Privacy policy" kind="secondary" small onPress={() => Linking.openURL(`${SITE_URL}/privacy`)} />
        <Button title="Help and support" kind="secondary" small onPress={() => Linking.openURL(`${SITE_URL}/support`)} />
      </Card>

      <Button
        title="Erase my data on this phone"
        kind="secondary"
        onPress={() =>
          Alert.alert('Erase everything?', 'Your name, family and journal will be removed from this phone. This cannot be undone.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Erase',
              style: 'destructive',
              onPress: async () => {
                await reset();
                router.replace('/onboarding');
              },
            },
          ])
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pill: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center' },
  pillOn: { borderWidth: 2, borderColor: Colors.night, backgroundColor: Colors.selectedBg },
  pillOff: { borderWidth: 1, borderColor: Colors.borderStrong, backgroundColor: Colors.paper },
});
