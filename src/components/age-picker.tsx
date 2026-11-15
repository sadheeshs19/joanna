import { View } from 'react-native';

import { Chip, Txt } from '@/components/ui';
import { Colors } from '@/constants/theme';
import { saveAgeRange } from '@/lib/api';
import { useStore } from '@/lib/store';

export const AGE_RANGES = [
  { id: 'under-18', label: 'Under 18' },
  { id: '18-24', label: '18–24' },
  { id: '25-34', label: '25–34' },
  { id: '35-44', label: '35–44' },
  { id: '45-54', label: '45–54' },
  { id: '55-64', label: '55–64' },
  { id: '65+', label: '65+' },
];

/** Optional age range. Tap again to remove it. Never shown to anyone else. */
export function AgePicker({ hint = true }: { hint?: boolean }) {
  const { profile, updateProfile } = useStore();
  const pick = (id: string) => {
    const next = profile.ageRange === id ? undefined : id;
    updateProfile({ ageRange: next });
    saveAgeRange(next ?? null);
  };
  return (
    <View style={{ gap: 8 }}>
      <Txt variant="label">Your age <Txt variant="caption" color={Colors.brown}>(optional)</Txt></Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {AGE_RANGES.map((a) => (
          <Chip key={a.id} label={a.label} selected={profile.ageRange === a.id} onPress={() => pick(a.id)} />
        ))}
      </View>
      {hint ? (
        <Txt variant="caption" color={Colors.brown}>
          Only used to understand who Joanna helps. Never shown to anyone. Tap again to remove.
        </Txt>
      ) : null}
    </View>
  );
}
