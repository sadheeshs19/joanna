import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { AgePicker } from '@/components/age-picker';
import { Button, Card, Field, Screen, StepHeader, Txt } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { useStore } from '@/lib/store';

const RELATIONS = ['Mother', 'Father', 'Spouse', 'Son', 'Daughter', 'Sister', 'Brother', 'Friend'];

export default function NameAndFamily() {
  const { profile, updateProfile, addFamily, removeFamily } = useStore();
  const [name, setName] = useState(profile.name);
  const [member, setMember] = useState('');
  const [relation, setRelation] = useState('Mother');

  const add = () => {
    addFamily(member, relation);
    setMember('');
  };

  const next = () => {
    // Don't lose someone typed in the box but not added yet.
    if (member.trim()) add();
    updateProfile({ name: name.trim() });
    router.push('/onboarding/kids' as never);
  };

  return (
    <Screen>
      <StepHeader step={1} total={3} />
      <View style={{ gap: 8 }}>
        <Txt variant="title">Who do you want to pray for?</Txt>
        <Txt color={Colors.brown}>Joanna will name them in your prayers each night.</Txt>
      </View>

      <Field label="Your first name" value={name} onChangeText={setName} placeholder="Misa" autoCapitalize="words" returnKeyType="next" />

      <AgePicker />

      <View style={{ gap: 10 }}>
        <Txt variant="label">Your family and friends</Txt>
        {profile.family.map((f) => (
          <Card key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.selectedBg, alignItems: 'center', justifyContent: 'center' }}>
              <Txt variant="label" color={Colors.night}>{f.name.slice(0, 1).toUpperCase()}</Txt>
            </View>
            <View style={{ flex: 1 }}>
              <Txt style={{ fontWeight: '500' }}>{f.name}</Txt>
              <Txt variant="caption" color={Colors.brown}>{f.relation}</Txt>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${f.name}`} onPress={() => removeFamily(f.id)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Txt color={Colors.brown}>✕</Txt>
            </Pressable>
          </Card>
        ))}

        <Field label="Name" value={member} onChangeText={setMember} placeholder="Grace" autoCapitalize="words" onSubmitEditing={add} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {RELATIONS.map((r) => (
            <Pressable
              key={r}
              accessibilityRole="button"
              accessibilityState={{ selected: relation === r }}
              onPress={() => setRelation(r)}
              style={{
                minHeight: 36,
                paddingHorizontal: 12,
                justifyContent: 'center',
                borderRadius: 18,
                borderWidth: relation === r ? 2 : 1,
                borderColor: relation === r ? Colors.night : Colors.borderStrong,
                backgroundColor: relation === r ? Colors.selectedBg : Colors.paper,
              }}>
              <Txt variant="small" color={relation === r ? Colors.night : Colors.ink}>{r}</Txt>
            </Pressable>
          ))}
        </View>
        <Button title="+ Add to my prayers" kind="secondary" onPress={add} disabled={!member.trim()} />
      </View>

      <Button title="Continue" onPress={next} disabled={!name.trim()} />
    </Screen>
  );
}
