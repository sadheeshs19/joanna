import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { showCircleError } from '@/components/circle-bits';
import { Txt } from '@/components/ui';
import { Colors, Fonts, Radius, Space } from '@/constants/theme';
import { bibleBooks, bibleChapter, bibleSearch, bibleSuggest, updateCircle, type BookInfo, type FoundVerse } from '@/lib/circles';

type Tab = 'suggested' | 'search' | 'browse';

/** The host picks a verse to pin: suggested for the circle, found by words or reference, or browsed in the KJV. */
export default function VersePicker() {
  const { circleId, about } = useLocalSearchParams<{ circleId: string; about?: string }>();
  const [tab, setTab] = useState<Tab>('suggested');
  const [suggested, setSuggested] = useState<FoundVerse[] | null>(null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<FoundVerse[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [books, setBooks] = useState<BookInfo[] | null>(null);
  const [book, setBook] = useState<BookInfo | null>(null);
  const [chapterNo, setChapterNo] = useState<number | null>(null);
  const [verses, setVerses] = useState<FoundVerse[] | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    bibleSuggest(about ?? '').then(setSuggested).catch(() => setSuggested([]));
  }, [about]);

  useEffect(() => {
    if (tab === 'browse' && !books) bibleBooks().then(setBooks).catch(() => setBooks([]));
  }, [tab, books]);

  // Search a moment after typing stops.
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const text = q.trim();
    if (text.length < 2) {
      setResults(null);
      return;
    }
    timer.current = setTimeout(() => {
      setSearching(true);
      bibleSearch(text)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 300);
  }, [q]);

  const openChapter = (b: BookInfo, n: number) => {
    setChapterNo(n);
    setVerses(null);
    bibleChapter(b.name, n).then(setVerses).catch(() => setVerses([]));
  };

  const pin = async (v: FoundVerse) => {
    setSaving(v.ref);
    try {
      await updateCircle(circleId, { verseRef: v.ref });
      router.back();
    } catch (e) {
      showCircleError(e);
    } finally {
      setSaving(null);
    }
  };

  const verseRow = ({ item }: { item: FoundVerse }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${item.ref}. ${item.text}. Pin to circle`} onPress={() => pin(item)} style={({ pressed }) => [styles.verse, pressed && { opacity: 0.85 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <Txt variant="label" color={Colors.night}>{item.ref}</Txt>
        {saving === item.ref ? <ActivityIndicator color={Colors.night} /> : <Txt variant="caption" color={Colors.brown}>Pin to circle</Txt>}
      </View>
      <Txt variant="small" style={{ fontFamily: Fonts.serif, fontSize: 15, lineHeight: 22 }}>{item.text}</Txt>
    </Pressable>
  );

  const crumb = tab === 'browse' && book ? (
    <View style={styles.crumbs}>
      <Pressable accessibilityRole="button" onPress={() => { setBook(null); setChapterNo(null); }} style={styles.crumb}>
        <Txt variant="small" color={Colors.night}>All books</Txt>
      </Pressable>
      <Txt variant="small" color={Colors.brown}>›</Txt>
      <Pressable accessibilityRole="button" onPress={() => setChapterNo(null)} style={styles.crumb}>
        <Txt variant="small" color={chapterNo ? Colors.night : Colors.ink}>{book.display}</Txt>
      </Pressable>
      {chapterNo ? (
        <>
          <Txt variant="small" color={Colors.brown}>›</Txt>
          <Txt variant="small">Chapter {chapterNo}</Txt>
        </>
      ) : null}
    </View>
  ) : null;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Txt variant="subheading">Choose a verse</Txt>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Txt color={Colors.brown}>Cancel</Txt>
        </Pressable>
      </View>

      <View style={styles.tabs} accessibilityRole="tablist">
        {(['suggested', 'search', 'browse'] as const).map((t) => (
          <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => setTab(t)} style={[styles.tab, tab === t && styles.tabOn]}>
            <Txt variant="small" color={tab === t ? Colors.moon : Colors.ink} style={{ fontFamily: Fonts.sansBold }}>
              {t === 'suggested' ? 'Suggested' : t === 'search' ? 'Search' : 'Browse'}
            </Txt>
          </Pressable>
        ))}
      </View>

      {tab === 'search' ? (
        <TextInput
          value={q}
          onChangeText={setQ}
          autoFocus
          placeholder="Words like “peace” or a reference like John 14:27"
          placeholderTextColor="#8A7B6C"
          style={styles.search}
          accessibilityLabel="Search the Bible"
          returnKeyType="search"
        />
      ) : null}
      {crumb}

      {tab === 'suggested' ? (
        suggested ? (
          <FlatList data={suggested} keyExtractor={(v) => v.ref} renderItem={verseRow} contentContainerStyle={styles.list} ListHeaderComponent={<Txt variant="caption" color={Colors.brown}>Verses that fit this circle</Txt>} />
        ) : (
          <ActivityIndicator color={Colors.night} style={{ marginTop: 40 }} />
        )
      ) : tab === 'search' ? (
        searching && !results ? (
          <ActivityIndicator color={Colors.night} style={{ marginTop: 40 }} />
        ) : (
          <FlatList
            data={results ?? []}
            keyExtractor={(v) => v.ref}
            renderItem={verseRow}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Txt variant="small" color={Colors.brown}>{results ? 'No verses found. Try other words.' : 'Search the whole King James Bible.'}</Txt>}
          />
        )
      ) : !books ? (
        <ActivityIndicator color={Colors.night} style={{ marginTop: 40 }} />
      ) : !book ? (
        <FlatList
          data={books}
          keyExtractor={(b) => b.name}
          numColumns={2}
          columnWrapperStyle={{ gap: 8 }}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" onPress={() => setBook(item)} style={styles.cell}>
              <Txt variant="small" numberOfLines={1}>{item.display}</Txt>
            </Pressable>
          )}
        />
      ) : !chapterNo ? (
        <FlatList
          data={Array.from({ length: book.chapters }, (_, i) => i + 1)}
          keyExtractor={(n) => String(n)}
          numColumns={5}
          columnWrapperStyle={{ gap: 8 }}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={`Chapter ${item}`} onPress={() => openChapter(book, item)} style={[styles.cell, { alignItems: 'center' }]}>
              <Txt variant="small">{item}</Txt>
            </Pressable>
          )}
        />
      ) : verses ? (
        <FlatList data={verses} keyExtractor={(v) => v.ref} renderItem={verseRow} contentContainerStyle={styles.list} />
      ) : (
        <ActivityIndicator color={Colors.night} style={{ marginTop: 40 }} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.parchment },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Space.xl, paddingTop: Space.md },
  tabs: { flexDirection: 'row', marginHorizontal: Space.xl, marginTop: Space.md, backgroundColor: Colors.sand, borderRadius: Radius.pill, padding: 4 },
  tab: { flex: 1, minHeight: 40, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: Colors.night },
  search: {
    marginHorizontal: Space.xl,
    marginTop: Space.md,
    minHeight: 48,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: Colors.paper,
    paddingHorizontal: 14,
    fontFamily: Fonts.sans,
    fontSize: 15,
    color: Colors.ink,
  },
  crumbs: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: Space.xl, marginTop: Space.md, flexWrap: 'wrap' },
  crumb: { minHeight: 32, justifyContent: 'center' },
  list: { padding: Space.xl, gap: 10, paddingBottom: 80 },
  verse: { backgroundColor: Colors.paper, borderColor: Colors.border, borderWidth: 1, borderRadius: 16, padding: 14, gap: 6 },
  cell: { flex: 1, backgroundColor: Colors.paper, borderColor: Colors.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
});
