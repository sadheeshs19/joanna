import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Fonts } from '@/constants/theme';

// A short welcome tour the first time someone reaches Home. It can be skipped, and replayed from Settings.

const KEY = 'joanna.tour.seen';
const listeners = new Set<() => void>();

/** Show the tour again (from Settings). */
export async function replayTour() {
  await AsyncStorage.removeItem(KEY).catch(() => {});
  listeners.forEach((l) => l());
}

const STEPS = [
  { icon: '🕯', title: "Tonight's prayer", body: 'Every night Joanna writes a bedtime prayer for you, with your family by name. Tap Begin prayer on the Tonight card.' },
  { icon: '🙏', title: 'Pray now', body: 'Worried about something? Type it into Pray now on Home and Joanna prays with you about it, right away.' },
  { icon: '👨‍👩‍👧', title: 'Your family', body: 'Add the people you pray for in the Family tab, with what you’re praying about. They’re named in your prayers.' },
  { icon: '✨', title: 'Prayer circles', body: 'Join a circle in the Circles tab to pray with others for the same thing, and share requests.' },
  { icon: '📖', title: 'Bible and journal', body: 'Read the Bible, save verses as cards to share, and write in your private journal. Your prayer requests live in the Family tab.' },
];

export function WelcomeTour() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const check = () =>
      AsyncStorage.getItem(KEY)
        .then((v) => {
          if (!v) {
            setStep(0);
            setOpen(true);
          }
        })
        .catch(() => {});
    check();
    listeners.add(check);
    return () => {
      listeners.delete(check);
    };
  }, []);

  const close = () => {
    setOpen(false);
    AsyncStorage.setItem(KEY, '1').catch(() => {});
  };
  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.icon}>{s.icon}</Text>
          <Text style={styles.title} accessibilityRole="header">{s.title}</Text>
          <Text style={styles.body}>{s.body}</Text>
          <View style={styles.dots} accessibilityLabel={`Step ${step + 1} of ${STEPS.length}`}>
            {STEPS.map((_, i) => (
              <View key={i} style={[styles.dot, i === step && styles.dotOn]} />
            ))}
          </View>
          <View style={styles.row}>
            <Pressable onPress={close} hitSlop={10} accessibilityRole="button">
              <Text style={styles.skip}>{last ? '' : 'Skip'}</Text>
            </Pressable>
            <Pressable onPress={() => (last ? close() : setStep(step + 1))} style={styles.next} accessibilityRole="button">
              <Text style={styles.nextText}>{last ? 'Start praying' : 'Next'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(10,12,28,0.72)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380, backgroundColor: '#F6F1E4', borderRadius: 26, padding: 26, alignItems: 'center', gap: 10 },
  icon: { fontSize: 46 },
  title: { fontFamily: Fonts.serifMedium, fontSize: 25, color: '#1f2442', textAlign: 'center' },
  body: { fontFamily: Fonts.sans, fontSize: 16, lineHeight: 23, color: '#4a4560', textAlign: 'center' },
  dots: { flexDirection: 'row', gap: 6, marginTop: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(26,20,17,0.2)' },
  dotOn: { backgroundColor: '#1f2442', width: 18 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch', marginTop: 10 },
  skip: { fontFamily: Fonts.sans, fontSize: 16, color: '#6b6680', minWidth: 40 },
  next: { backgroundColor: '#1f2442', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 22 },
  nextText: { fontFamily: Fonts.sansBold, color: '#F6F1E4', fontSize: 16 },
});
