import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, Txt } from '@/components/ui';
import { Colors, Fonts } from '@/constants/theme';
import { bibleBooks, bibleChapter, bibleSearch, type BookInfo, type FoundVerse } from '@/lib/circles';

// The whole King James Bible, a chapter at a time (read chapters are kept on the phone for offline reading).
const PLACE_KEY = 'joanna.bible.place';
const CHAPTER_KEY = (book: string, c: number) => `joanna.bible.ch.${book}.${c}`;
const BOOKS_KEY = 'joanna.bible.books';
const OLD_TESTAMENT = 39;

/** Good places to start at bedtime. */
const FOR_SLEEP: { label: string; book: string; c: number }[] = [
  { label: 'Psalm 23', book: 'Psalms', c: 23 },
  { label: 'Psalm 121', book: 'Psalms', c: 121 },
  { label: 'Psalm 91', book: 'Psalms', c: 91 },
  { label: 'Psalm 4', book: 'Psalms', c: 4 },
  { label: 'Matthew 6', book: 'Matthew', c: 6 },
  { label: 'John 14', book: 'John', c: 14 },
  { label: 'Romans 8', book: 'Romans', c: 8 },
  { label: 'Luke 2', book: 'Luke', c: 2 },
];

type Place = { book: string; c: number };

async function loadChapter(book: string, c: number): Promise<FoundVerse[]> {
  const key = CHAPTER_KEY(book, c);
  try {
    const fresh = await bibleChapter(book, c);
    AsyncStorage.setItem(key, JSON.stringify(fresh)).catch(() => {});
    return fresh;
  } catch (e) {
    const saved = await AsyncStorage.getItem(key).catch(() => null);
    if (saved) return JSON.parse(saved) as FoundVerse[];
    throw e;
  }
}

export default function Bible() {
  const [books, setBooks] = useState<BookInfo[] | null>(null);
  const [place, setPlace] = useState<Place>({ book: 'Psalms', c: 23 });
  const [verses, setVerses] = useState<FoundVerse[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [picker, setPicker] = useState<'closed' | 'books' | string>('closed'); // a book name = choosing its chapter
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FoundVerse[] | null>(null);
  const [searching, setSearching] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  // Books (cached), and the last place read.
  useEffect(() => {
    AsyncStorage.getItem(BOOKS_KEY).then((s) => s && setBooks((b) => b ?? JSON.parse(s))).catch(() => {});
    bibleBooks()
      .then((b) => {
        setBooks(b);
        AsyncStorage.setItem(BOOKS_KEY, JSON.stringify(b)).catch(() => {});
      })
      .catch(() => {});
    AsyncStorage.getItem(PLACE_KEY)
      .then((s) => s && setPlace(JSON.parse(s)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let live = true;
    setVerses(null);
    setFailed(false);
    setSelected(null);
    loadChapter(place.book, place.c)
      .then((v) => live && setVerses(v))
      .catch(() => live && setFailed(true));
    AsyncStorage.setItem(PLACE_KEY, JSON.stringify(place)).catch(() => {});
    scroll.current?.scrollTo({ y: 0, animated: false });
    return () => {
      live = false;
    };
  }, [place]);

  const book = books?.find((b) => b.name === place.book);
  const title = `${book?.display ?? (place.book === 'Psalms' ? 'Psalm' : place.book)} ${place.c}`;
  const index = books?.findIndex((b) => b.name === place.book) ?? -1;

  const go = (p: Place) => {
    setPicker('closed');
    setResults(null);
    setQuery('');
    setPlace(p);
  };
  const next = () => {
    if (!books || !book) return;
    if (place.c < book.chapters) go({ book: place.book, c: place.c + 1 });
    else if (index < books.length - 1) go({ book: books[index + 1].name, c: 1 });
  };
  const prev = () => {
    if (!books) return;
    if (place.c > 1) go({ book: place.book, c: place.c - 1 });
    else if (index > 0) go({ book: books[index - 1].name, c: books[index - 1].chapters });
  };

  const runSearch = async () => {
    const q = query.trim();
    if (!q) return setResults(null);
    setSearching(true);
    try {
      setResults(await bibleSearch(q));
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  /** "John 3:16" → open John 3 with verse 16 picked. */
  const openRef = (ref: string) => {
    const m = /^(.*) (\d+):(\d+)/.exec(ref);
    if (!m) return;
    const name = m[1] === 'Psalm' ? 'Psalms' : m[1];
    go({ book: name, c: Number(m[2]) });
    setTimeout(() => setSelected(Number(m[3])), 400);
  };

  const verse = verses && selected ? verses[selected - 1] : null;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: Colors.parchment }}>
      <ScrollView ref={scroll} contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 12, paddingTop: 8 }}>
          <Txt variant="title">Bible</Txt>

          {/* Search: words ("peace", "do not fear") or a reference ("John 3:16") */}
          <View style={styles.searchRow}>
            <TextInput
              value={query}
              onChangeText={(t) => {
                setQuery(t);
                if (!t.trim()) setResults(null);
              }}
              onSubmitEditing={runSearch}
              returnKeyType="search"
              placeholder="Search: peace, do not fear, John 3:16"
              placeholderTextColor="#8C7A64"
              accessibilityLabel="Search the Bible"
              style={styles.search}
            />
            <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={runSearch} style={styles.searchBtn}>
              {searching ? <ActivityIndicator color={Colors.moon} /> : <Txt color={Colors.moon} style={{ fontSize: 18 }}>⌕</Txt>}
            </Pressable>
          </View>

          {/* Where you are: tap to choose any book and chapter */}
          <Pressable accessibilityRole="button" accessibilityLabel={`${title}. Choose a book and chapter`} onPress={() => setPicker(picker === 'closed' ? 'books' : 'closed')} style={styles.placeBtn}>
            <Text style={styles.placeText}>{title}</Text>
            <Txt color={Colors.brown} style={{ fontSize: 16 }}>{picker === 'closed' ? 'Choose ▾' : 'Close ▴'}</Txt>
          </Pressable>
        </View>

        {results ? (
          <View style={{ gap: 10 }}>
            <Txt variant="label">{results.length ? `${results.length} verses found` : 'Nothing found. Try other words.'}</Txt>
            {results.map((r) => (
              <Pressable key={r.ref} accessibilityRole="button" onPress={() => openRef(r.ref)}>
                <Card style={{ gap: 6 }}>
                  <Text style={styles.resultText}>{r.text}</Text>
                  <Txt color={Colors.brown} style={{ fontSize: 14 }}>{r.ref} · Read the chapter ›</Txt>
                </Card>
              </Pressable>
            ))}
          </View>
        ) : picker === 'books' ? (
          <BookPicker books={books} current={place.book} onPick={(b) => (b.chapters === 1 ? go({ book: b.name, c: 1 }) : setPicker(b.name))} />
        ) : picker !== 'closed' ? (
          <ChapterPicker book={books?.find((b) => b.name === picker)} current={place.book === picker ? place.c : 0} onBack={() => setPicker('books')} onPick={(c) => go({ book: picker, c })} />
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <Txt variant="caption" color={Colors.brown} style={{ alignSelf: 'center' }}>For bedtime</Txt>
              {FOR_SLEEP.map((s) => {
                const on = s.book === place.book && s.c === place.c;
                return (
                  <Pressable key={s.label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => go(s)} style={[styles.pill, on ? styles.pillOn : styles.pillOff]}>
                    <Txt variant="small" color={on ? Colors.night : Colors.ink}>{s.label}</Txt>
                  </Pressable>
                );
              })}
            </ScrollView>

            {failed ? (
              <Card style={{ gap: 10 }}>
                <Txt color={Colors.brown}>This chapter could not load. Check your connection.</Txt>
                <Button title="Try again" small kind="secondary" onPress={() => setPlace({ ...place })} />
              </Card>
            ) : !verses ? (
              <ActivityIndicator color={Colors.night} style={{ marginTop: 40 }} />
            ) : (
              <View style={{ gap: 4 }}>
                <Txt variant="caption" color={Colors.brown}>King James Version · tap a verse to share it</Txt>
                {verses.map((v, i) => {
                  const n = i + 1;
                  const on = n === selected;
                  return (
                    <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setSelected(on ? null : n)} style={[styles.verse, on && styles.verseOn]}>
                      <Text style={styles.verseText}>
                        <Text style={styles.verseNum}>{n}  </Text>
                        {v.text}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {verse ? (
              <Card>
                <Txt variant="label">{verse.ref}</Txt>
                <Button title="Make a verse card" onPress={() => router.push({ pathname: '/share-verse', params: { text: verse.text, ref: verse.ref } })} />
              </Card>
            ) : null}

            {verses ? (
              <View style={styles.navRow}>
                <Pressable accessibilityRole="button" onPress={prev} disabled={index <= 0 && place.c <= 1} style={styles.navBtn}>
                  <Txt style={{ fontSize: 16 }}>‹ Previous</Txt>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={next} style={[styles.navBtn, styles.navNext]}>
                  <Txt color={Colors.moon} style={{ fontSize: 16, fontFamily: Fonts.sansBold }}>Next chapter ›</Txt>
                </Pressable>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function BookPicker({ books, current, onPick }: { books: BookInfo[] | null; current: string; onPick: (b: BookInfo) => void }) {
  const groups = useMemo(() => (books ? [['Old Testament', books.slice(0, OLD_TESTAMENT)], ['New Testament', books.slice(OLD_TESTAMENT)]] as const : []), [books]);
  if (!books) return <ActivityIndicator color={Colors.night} style={{ marginTop: 30 }} />;
  return (
    <View style={{ gap: 16 }}>
      {groups.map(([label, list]) => (
        <View key={label} style={{ gap: 8 }}>
          <Txt variant="label" style={{ fontSize: 15 }}>{label}</Txt>
          <View style={styles.grid}>
            {list.map((b) => (
              <Pressable key={b.name} accessibilityRole="button" onPress={() => onPick(b)} style={[styles.bookCell, b.name === current && styles.cellOn]}>
                <Txt style={{ fontSize: 16 }} numberOfLines={1}>{b.display === 'Psalm' ? 'Psalms' : b.display}</Txt>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function ChapterPicker({ book, current, onPick, onBack }: { book?: BookInfo; current: number; onPick: (c: number) => void; onBack: () => void }) {
  if (!book) return null;
  return (
    <View style={{ gap: 12 }}>
      <Pressable accessibilityRole="button" onPress={onBack} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Txt color={Colors.brown} style={{ fontSize: 16 }}>‹ All books</Txt>
      </Pressable>
      <Txt variant="subheading">{book.display === 'Psalm' ? 'Psalms' : book.display}</Txt>
      <View style={styles.grid}>
        {Array.from({ length: book.chapters }, (_, i) => i + 1).map((c) => (
          <Pressable key={c} accessibilityRole="button" accessibilityLabel={`Chapter ${c}`} onPress={() => onPick(c)} style={[styles.chapterCell, c === current && styles.cellOn]}>
            <Txt style={{ fontSize: 17 }}>{c}</Txt>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { paddingHorizontal: 20, paddingBottom: 96, gap: 16 },
  searchRow: { flexDirection: 'row', gap: 8 },
  search: { flex: 1, minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: Colors.borderStrong, backgroundColor: Colors.paper, paddingHorizontal: 14, fontSize: 16, color: Colors.ink, fontFamily: Fonts.sans },
  searchBtn: { width: 48, height: 48, borderRadius: 14, backgroundColor: Colors.night, alignItems: 'center', justifyContent: 'center' },
  placeBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, paddingHorizontal: 16, borderRadius: 14, backgroundColor: Colors.selectedBg, borderWidth: 1, borderColor: Colors.night },
  placeText: { fontFamily: Fonts.serifMedium, fontSize: 22, color: Colors.ink },
  pill: { minHeight: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center' },
  pillOn: { borderWidth: 2, borderColor: Colors.night, backgroundColor: Colors.selectedBg },
  pillOff: { borderWidth: 1, borderColor: Colors.borderStrong, backgroundColor: Colors.paper },
  verse: { borderRadius: 10, paddingVertical: 6, paddingHorizontal: 8, marginHorizontal: -8 },
  verseOn: { backgroundColor: Colors.selectedBg },
  verseText: { fontFamily: Fonts.serif, fontSize: 19, lineHeight: 31, color: Colors.ink },
  verseNum: { fontFamily: Fonts.sansMedium, fontSize: 13, color: Colors.brown },
  resultText: { fontFamily: Fonts.serif, fontSize: 17, lineHeight: 27, color: Colors.ink },
  navRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  navBtn: { flex: 1, minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: Colors.borderStrong, backgroundColor: Colors.paper, alignItems: 'center', justifyContent: 'center' },
  navNext: { backgroundColor: Colors.night, borderColor: Colors.night },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bookCell: { width: '31.5%', minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.paper, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  chapterCell: { width: 54, height: 54, borderRadius: 12, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.paper, alignItems: 'center', justifyContent: 'center' },
  cellOn: { borderWidth: 2, borderColor: Colors.night, backgroundColor: Colors.selectedBg },
});
