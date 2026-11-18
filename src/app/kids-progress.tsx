import { router } from 'expo-router';

import { KidsPrayers } from '@/components/kids-prayers';
import { Button, Screen, Txt } from '@/components/ui';
import { Colors } from '@/constants/theme';

/** Full details of each child's bedtime prayers, opened from the summary on Home. */
export default function KidsProgress() {
  return (
    <Screen>
      <Txt variant="heading">Kids&apos; prayers</Txt>
      <Txt variant="small" color={Colors.brown}>A candle lights for every night your child hears their bedtime prayer to the end.</Txt>
      <KidsPrayers />
      <Button title="Close" kind="secondary" onPress={() => router.back()} />
    </Screen>
  );
}
