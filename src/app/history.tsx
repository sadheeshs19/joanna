import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Screen, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { nightKey } from '@/lib/api';
import { listSaved, removeSaved, type SavedPrayer } from '@/lib/history';
import { usePurchases } from '@/lib/purchases';

function dateLabel(night: string) {
  if (night === nightKey()) return 'Tonight';
  return new Date(`${night}T21:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Every prayer that has played, newest first. Replaying is Premium, except tonight's. */
export default function History() {
  const { isPremium } = usePurchases();
  const [list, setList] = useState<SavedPrayer[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      listSaved().then((l) => setList([...l]));
    }, []),
  );

  const open = (p: SavedPrayer) => {
    if (isPremium || p.night === nightKey()) router.push({ pathname: '/player', params: { kind: p.kind, saved: p.id } });
    else router.push({ pathname: '/onboarding/paywall', params: { from: 'app' } });
  };

  const remove = (p: SavedPrayer) =>
    Alert.alert('Remove this prayer?', 'It will be removed from this phone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await removeSaved(p.id);
          setList([...(await listSaved())]);
        },
      },
    ]);

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Txt variant="subheading">Past prayers</Txt>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt color={Colors.brown}>Done</Txt>
        </Pressable>
      </View>

      <Txt variant="small" color={Colors.inkSoft}>
        Every prayer you hear is kept here on your phone, so you can listen again to one that meant something. Prayers you type into Pray now stay private and are never kept.
      </Txt>

      {!isPremium ? (
        <Card>
          <Txt variant="small">Tonight&apos;s prayers are always here. To hear any earlier prayer again, try Joanna Premium.</Txt>
          <Button title="Try 7 days free" small onPress={() => router.push({ pathname: '/onboarding/paywall', params: { from: 'app' } })} />
        </Card>
      ) : null}

      {list && !list.length ? (
        <Card>
          <Txt variant="small" color={Colors.inkSoft}>Your prayers will appear here after you listen to them.</Txt>
        </Card>
      ) : null}

      <View style={{ gap: 10 }}>
        {(list ?? []).map((p) => {
          const locked = !isPremium && p.night !== nightKey();
          const first = p.script.split(/\n+/).find(Boolean) ?? '';
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={`${p.title}, ${dateLabel(p.night)}${locked ? ', Premium' : ''}`}
              onPress={() => open(p)}
              onLongPress={() => remove(p)}
              style={styles.row}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                <Txt variant="label" style={{ flex: 1 }}>{p.title}</Txt>
                <Txt variant="caption" color={Colors.brown}>{locked ? '🔒 ' : ''}{dateLabel(p.night)}</Txt>
              </View>
              <Txt variant="small" color={Colors.inkSoft} numberOfLines={2} style={{ fontFamily: Fonts.serifItalic }}>
                {first}
              </Txt>
            </Pressable>
          );
        })}
      </View>
      {list?.length ? (
        <Txt variant="caption" color={Colors.brown} style={{ textAlign: 'center' }}>Press and hold a prayer to remove it.</Txt>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8 },
  row: {
    gap: 6,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.paper,
  },
});
