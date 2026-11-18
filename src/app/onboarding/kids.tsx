import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Card, Chip, Field, Screen, StepHeader, Txt } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { CHILD } from '@/lib/kids';
import { useStore } from '@/lib/store';

const KINDS = ['Son', 'Daughter', 'Grandchild'];

/** Onboarding, step 2: children to pray with at bedtime, so the kids' prayers are there from the first night. */
export default function Kids() {
  const { profile, addFamily, removeFamily } = useStore();
  const kids = profile.family.filter((f) => CHILD.test(f.relation));
  const [yes, setYes] = useState(kids.length > 0);
  const [name, setName] = useState('');
  const [kind, setKind] = useState('Son');

  const add = () => {
    if (!name.trim()) return;
    addFamily(name, kind);
    setName('');
  };
  const next = () => {
    // a name typed but not added yet still counts
    if (yes && name.trim()) add();
    router.push('/onboarding/intentions');
  };

  return (
    <Screen>
      <StepHeader step={2} total={3} />
      <View style={{ gap: 8 }}>
        <Txt variant="title">Do you pray with your children at bedtime?</Txt>
        <Txt color={Colors.brown}>Joanna can pray with each child by name, and you&apos;ll see every night they&apos;ve prayed.</Txt>
      </View>

      {!yes ? (
        <View style={{ gap: 10 }}>
          <Chip label="Yes, I have children" onPress={() => setYes(true)} style={{ alignItems: 'flex-start' }} />
          <Chip label="Not now" onPress={next} style={{ alignItems: 'flex-start' }} />
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Txt variant="label">Your children</Txt>
          {kids.map((k) => (
            <Card key={k.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: Colors.selectedBg, alignItems: 'center', justifyContent: 'center' }}>
                <Txt>🕯</Txt>
              </View>
              <View style={{ flex: 1 }}>
                <Txt style={{ fontWeight: '500' }}>{k.name}</Txt>
                <Txt variant="caption" color={Colors.brown}>{k.relation}</Txt>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${k.name}`} onPress={() => removeFamily(k.id)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Txt color={Colors.brown}>✕</Txt>
              </Pressable>
            </Card>
          ))}
          <Field label="Child's first name" value={name} onChangeText={setName} placeholder="Mia" autoCapitalize="words" onSubmitEditing={add} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {KINDS.map((k) => (
              <Chip key={k} label={k} selected={kind === k} onPress={() => setKind(k)} />
            ))}
          </View>
          <Button title="+ Add my child" kind="secondary" onPress={add} disabled={!name.trim()} />
          <Txt variant="caption" color={Colors.brown}>Just a first name. You can add more children later in the Family tab.</Txt>
        </View>
      )}

      {yes ? <Button title="Continue" onPress={next} disabled={!kids.length && !name.trim()} /> : null}
      {yes && !kids.length ? (
        <Pressable accessibilityRole="button" onPress={() => router.push('/onboarding/intentions')} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Txt variant="small" color={Colors.brown}>Skip for now</Txt>
        </Pressable>
      ) : null}
    </Screen>
  );
}
