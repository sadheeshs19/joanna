import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Chip, Screen, StepHeader, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { prepareAhead } from '@/lib/api';
import { track } from '@/lib/analytics';
import { sampleUsed } from '@/lib/sample';
import { useStore } from '@/lib/store';
import { INTENTIONS, TRADITIONS } from '@/lib/options';

/** Setup, step 2 of 2: what's on your heart. The tradition starts on "Just Christian" and can be changed here. */
export default function Intentions() {
  const { profile, requests, updateProfile } = useStore();
  const [showTraditions, setShowTraditions] = useState(false);
  const tradition = TRADITIONS.find((t) => t.id === profile.tradition) ?? TRADITIONS[TRADITIONS.length - 1];

  const toggle = (i: string) =>
    updateProfile({ intentions: profile.intentions.includes(i) ? profile.intentions.filter((x) => x !== i) : [...profile.intentions, i] });

  const next = () => {
    track('setup_intentions_done', { intentions: profile.intentions.length });
    // Start writing the 1-minute first prayer now, so it is ready by the time they tap play
    // (not if this phone already played it: setup then shows only Continue).
    sampleUsed().then((used) => {
      if (!used) prepareAhead('night', profile, requests, { first: true });
    });
    router.push('/onboarding/first' as never);
  };

  return (
    <Screen>
      <StepHeader step={2} total={2} />
      <View style={{ gap: 8 }}>
        <Txt variant="title">What&apos;s on your heart?</Txt>
        <Txt color={Colors.brown}>Pick as many as you like.</Txt>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {INTENTIONS.map((i) => (
          <Chip key={i} label={i} selected={profile.intentions.includes(i)} onPress={() => toggle(i)} style={{ width: '48%' }} />
        ))}
      </View>

      {showTraditions ? (
        <View style={{ gap: 10 }}>
          <Txt variant="label">Your tradition</Txt>
          {TRADITIONS.map((t) => (
            <Chip key={t.id} label={t.label} selected={profile.tradition === t.id} onPress={() => updateProfile({ tradition: t.id })} style={{ alignItems: 'flex-start' }} />
          ))}
          <Txt variant="caption" color={Colors.brown}>This shapes the wording of your prayers, such as whether Mary and the saints are mentioned.</Txt>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Tradition: ${tradition.label}. Change`}
          onPress={() => setShowTraditions(true)}
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Txt variant="small" color={Colors.brown}>
            Tradition: <Txt variant="small" color={Colors.ink} style={{ fontFamily: Fonts.sansBold }}>{tradition.label}</Txt>
          </Txt>
          <Txt variant="small" color={Colors.goldInk} style={{ fontFamily: Fonts.sansMedium, marginLeft: 8 }}>Change</Txt>
        </Pressable>
      )}

      <Button title="Hear my first prayer" onPress={next} disabled={profile.intentions.length === 0} />
    </Screen>
  );
}
