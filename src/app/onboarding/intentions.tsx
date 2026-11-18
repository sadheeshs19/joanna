import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Chip, Screen, StepHeader, Txt } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { prepareAhead } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useStore } from '@/lib/store';
import { INTENTIONS, TRADITIONS } from '@/lib/options';


export default function Intentions() {
  const { profile, requests, updateProfile } = useStore();
  const { session } = useAuth();

  const toggle = (i: string) =>
    updateProfile({ intentions: profile.intentions.includes(i) ? profile.intentions.filter((x) => x !== i) : [...profile.intentions, i] });

  return (
    <Screen>
      <StepHeader step={3} total={3} />
      <View style={{ gap: 8 }}>
        <Txt variant="title">What&apos;s on your heart?</Txt>
        <Txt color={Colors.brown}>Pick as many as you like.</Txt>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {INTENTIONS.map((i) => (
          <Chip key={i} label={i} selected={profile.intentions.includes(i)} onPress={() => toggle(i)} style={{ width: '48%' }} />
        ))}
      </View>
      <View style={{ gap: 10 }}>
        <Txt variant="label">Your tradition</Txt>
        {TRADITIONS.map((t) => (
          <Chip key={t.id} label={t.label} selected={profile.tradition === t.id} onPress={() => updateProfile({ tradition: t.id })} style={{ alignItems: 'flex-start' }} />
        ))}
        <Txt variant="caption" color={Colors.brown}>This shapes the wording of your prayers, such as whether Mary and the saints are mentioned.</Txt>
      </View>
      <Button title="Create my prayer" onPress={() => {
          // Start writing the first prayer now, so it is ready by the time they reach it.
          prepareAhead('night', profile, requests, { first: true });
          // Already signed in ("I already have an account" with nothing saved yet): no need to ask again.
          if (session) router.push({ pathname: '/player', params: { kind: 'night', first: '1' } });
          else router.push('/onboarding/account');
        }} disabled={profile.intentions.length === 0} />
    </Screen>
  );
}
