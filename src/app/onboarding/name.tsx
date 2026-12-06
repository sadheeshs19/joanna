import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Chip, Field, Screen, StepHeader, Txt } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { useStore } from '@/lib/store';

const RELATIONS = ['Mother', 'Father', 'Spouse', 'Child', 'Friend'];

/** Setup, step 1 of 2: your first name and one person you love. More people can be added later. */
export default function NameAndFamily() {
  const { profile, updateProfile, addFamily, removeFamily, updateFamily } = useStore();
  // Coming back to this step: show the person already added, so they are changed, not added twice.
  const first = profile.family[0];
  const [name, setName] = useState(profile.name);
  const [member, setMember] = useState(first?.name ?? '');
  const [relation, setRelation] = useState(first && RELATIONS.includes(first.relation) ? first.relation : 'Mother');

  const next = () => {
    const who = member.trim();
    if (first) {
      if (who) updateFamily(first.id, { name: who, relation });
      else removeFamily(first.id);
    } else if (who) addFamily(who, relation);
    updateProfile({ name: name.trim() });
    track('setup_name_done', { added_person: !!who });
    router.push('/onboarding/intentions');
  };

  return (
    <Screen>
      <StepHeader step={1} total={2} />
      <View style={{ gap: 8 }}>
        <Txt variant="title">Who do you want to pray for?</Txt>
        <Txt color={Colors.brown}>Joanna will name them in your prayers each night.</Txt>
      </View>

      <Field label="Your first name" value={name} onChangeText={setName} placeholder="Misa" autoCapitalize="words" returnKeyType="next" />

      <View style={{ gap: 12 }}>
        <Field label="Someone you love" value={member} onChangeText={setMember} placeholder="Grace" autoCapitalize="words" returnKeyType="done" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {RELATIONS.map((r) => (
            <Chip key={r} label={r} selected={relation === r} onPress={() => setRelation(r)} />
          ))}
        </View>
        <Txt variant="small" color={Colors.brown}>You can add more people later.</Txt>
      </View>

      <Button title="Continue" onPress={next} disabled={!name.trim()} />
    </Screen>
  );
}
