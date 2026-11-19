import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { PROMPTS, promptOfDay, withEdit, withEntry, withoutEntry } from '@/lib/journal';
import { useStore } from '@/lib/store';

/** Write a journal entry, or open one to change or delete it. */
export default function JournalWrite() {
  const params = useLocalSearchParams<{ id?: string; prompt?: string }>();
  const { profile, updateProfile } = useStore();
  const insets = useSafeAreaInsets();
  const existing = params.id ? (profile.journal ?? []).find((e) => e.id === params.id) : undefined;
  const [prompt, setPrompt] = useState<string | undefined>(existing ? existing.prompt : (params.prompt ?? promptOfDay()));
  const [text, setText] = useState(existing?.text ?? '');
  const when = existing ? new Date(existing.createdAt) : new Date();

  const save = () => {
    if (!text.trim()) return router.back();
    updateProfile(existing ? withEdit(profile, existing.id, text) : withEntry(profile, text, prompt));
    router.back();
  };
  const remove = () =>
    Alert.alert('Delete this entry?', 'It will be removed from your journal.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (existing) updateProfile(withoutEntry(profile, existing.id));
          router.back();
        },
      },
    ]);
  const nextPrompt = () => {
    const i = prompt ? PROMPTS.indexOf(prompt) : -1;
    setPrompt(PROMPTS[(i + 1) % PROMPTS.length]);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: Colors.parchment }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.topBtn}>
          <Txt color={Colors.brown}>Cancel</Txt>
        </Pressable>
        <Txt variant="caption" color={Colors.brown} style={{ fontFamily: Fonts.sansBold }}>
          {when.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
        </Txt>
        <Pressable accessibilityRole="button" onPress={save} style={[styles.topBtn, { alignItems: 'flex-end' }]}>
          <Txt color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>Save</Txt>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        {prompt ? (
          <View style={{ gap: 4 }}>
            <Txt style={styles.prompt}>{prompt}</Txt>
            {!existing ? (
              <Pressable accessibilityRole="button" onPress={nextPrompt} hitSlop={6} style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }}>
                <Txt variant="small" color={Colors.night} style={{ fontFamily: Fonts.sansBold }}>Another question ›</Txt>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <TextInput
          value={text}
          onChangeText={setText}
          multiline
          autoFocus={!existing}
          placeholder="Write anything. Only you will see it."
          placeholderTextColor={Colors.brown}
          accessibilityLabel={prompt ?? 'Journal entry'}
          maxLength={5000}
          style={styles.input}
        />
        {!existing && prompt ? (
          <Pressable accessibilityRole="button" onPress={() => setPrompt(undefined)} style={{ minHeight: 36, justifyContent: 'center' }}>
            <Txt variant="caption" color={Colors.brown}>Write without a question</Txt>
          </Pressable>
        ) : null}
        <Txt variant="caption" color={Colors.brown}>Private. Saved on your phone, and to your account if you’re signed in. Never shared with your family or circles.</Txt>
        {existing ? <Button title="Delete entry" kind="secondary" small onPress={remove} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: Colors.border },
  topBtn: { minWidth: 70, minHeight: 44, justifyContent: 'center' },
  prompt: { fontFamily: Fonts.serifMedium, fontSize: 24, lineHeight: 31, color: Colors.ink },
  input: { fontFamily: Fonts.serif, fontSize: 18, lineHeight: 28, color: Colors.ink, minHeight: 240, textAlignVertical: 'top', padding: 0 },
});
