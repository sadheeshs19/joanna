// The King James Bible (public domain): look up references, search, and suggest verses for a circle.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

type Book = { n: string; c: string[][] };
const BOOKS: Book[] = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'kjv.json'), 'utf8'));

export type Verse = { ref: string; text: string };

/** "Psalms" reads as "Psalm 23:4" in a reference. */
function display(book: string) {
  return book === 'Psalms' ? 'Psalm' : book;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const ALIASES: Record<string, string> = {
  psalm: 'Psalms', ps: 'Psalms', psa: 'Psalms', songofsongs: 'Song of Solomon', song: 'Song of Solomon', songs: 'Song of Solomon',
  gen: 'Genesis', ex: 'Exodus', exo: 'Exodus', lev: 'Leviticus', num: 'Numbers', deut: 'Deuteronomy', josh: 'Joshua',
  prov: 'Proverbs', pro: 'Proverbs', eccl: 'Ecclesiastes', isa: 'Isaiah', jer: 'Jeremiah', lam: 'Lamentations', ezek: 'Ezekiel',
  dan: 'Daniel', matt: 'Matthew', mt: 'Matthew', mk: 'Mark', lk: 'Luke', jn: 'John', rom: 'Romans', gal: 'Galatians',
  eph: 'Ephesians', phil: 'Philippians', col: 'Colossians', heb: 'Hebrews', jas: 'James', rev: 'Revelation', revelations: 'Revelation',
};
const BY_NAME = new Map<string, Book>();
for (const b of BOOKS) BY_NAME.set(norm(b.n), b);
for (const [k, v] of Object.entries(ALIASES)) BY_NAME.set(k, BY_NAME.get(norm(v))!);
// "1 cor", "2 tim" and similar short forms of numbered books.
for (const b of BOOKS) {
  const m = /^(\d) (\w+)/.exec(b.n);
  if (m) for (let len = 3; len < m[2].length; len++) if (!BY_NAME.has(norm(m[1] + m[2].slice(0, len)))) BY_NAME.set(norm(m[1] + m[2].slice(0, len)), b);
}
for (const b of BOOKS) for (let len = 3; len < b.n.length; len++) if (!/^\d/.test(b.n) && !BY_NAME.has(norm(b.n.slice(0, len)))) BY_NAME.set(norm(b.n.slice(0, len)), b);

export function bookList() {
  return BOOKS.map((b) => ({ name: b.n, display: display(b.n), chapters: b.c.length }));
}

export function chapter(book: string, c: number): Verse[] | null {
  const b = BY_NAME.get(norm(book));
  const verses = b?.c[c - 1];
  if (!b || !verses) return null;
  return verses.map((text, i) => ({ ref: `${display(b.n)} ${c}:${i + 1}`, text }));
}

/** "Isaiah 41:10", "ps 23:1-3", "1 Cor 13:4" → the verse(s), up to 6 verses long. */
export function lookup(ref: string): Verse | null {
  const m = /^\s*([1-3]?\s*[A-Za-z][A-Za-z .]*?)\s*(\d{1,3})\s*[:.]\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*$/.exec(ref ?? '');
  if (!m) return null;
  const b = BY_NAME.get(norm(m[1]));
  const c = Number(m[2]);
  const v1 = Number(m[3]);
  const v2 = m[4] ? Number(m[4]) : v1;
  const verses = b?.c[c - 1];
  if (!b || !verses || v1 < 1 || v2 < v1 || v2 > verses.length || v2 - v1 > 5) return null;
  return {
    ref: `${display(b.n)} ${c}:${v1}${v2 > v1 ? `-${v2}` : ''}`,
    text: verses.slice(v1 - 1, v2).join(' '),
  };
}

// Everyday words people search with, and the King James words that carry the same idea.
const WORDS: Record<string, string[]> = {
  afraid: ['fear', 'afraid'], fear: ['fear', 'afraid'], scared: ['fear', 'afraid'],
  anxious: ['careful', 'fear', 'troubled', 'care'], anxiety: ['careful', 'fear', 'troubled', 'care'], worry: ['careful', 'care', 'troubled', 'thought'], worried: ['careful', 'care', 'troubled'],
  heal: ['heal', 'healed', 'healeth', 'health'], healing: ['heal', 'healed', 'healeth', 'health'], health: ['health', 'heal'], sick: ['sick', 'heal', 'sickness'], illness: ['sick', 'sickness', 'heal'], surgery: ['heal', 'health', 'strength'],
  strength: ['strength', 'strengthen', 'strong'], strong: ['strong', 'strength'], courage: ['courage', 'strong'],
  peace: ['peace'], rest: ['rest'], sleep: ['sleep', 'rest'], calm: ['peace', 'still', 'quiet'],
  love: ['love', 'loveth', 'beloved'], joy: ['joy', 'rejoice'], hope: ['hope'], faith: ['faith', 'believe'], trust: ['trust'],
  grief: ['mourn', 'comfort', 'sorrow', 'weep'], death: ['death', 'die', 'life'], comfort: ['comfort'], sad: ['sorrow', 'mourn', 'weep'],
  exam: ['wisdom', 'understanding', 'knowledge'], exams: ['wisdom', 'understanding', 'knowledge'], study: ['wisdom', 'understanding', 'knowledge'], wisdom: ['wisdom'],
  job: ['labour', 'work', 'provide'], work: ['work', 'labour'], money: ['provide', 'supply', 'riches'], provision: ['provide', 'supply'],
  marriage: ['wife', 'husband', 'marriage'], husband: ['husband'], wife: ['wife'], family: ['house', 'household', 'children'],
  children: ['children', 'child'], baby: ['child', 'womb'], pregnancy: ['child', 'womb'], travel: ['way', 'journey', 'goest'], safety: ['safety', 'safely', 'keep', 'preserve'],
  forgive: ['forgive', 'forgiven', 'forgiveness'], forgiveness: ['forgive', 'forgiven', 'forgiveness'], guidance: ['guide', 'lead', 'direct', 'path'], lonely: ['alone', 'forsake', 'leave'],
};

const INDEX: { ref: string; text: string; lower: string }[] = [];
for (const b of BOOKS) b.c.forEach((verses, ci) => verses.forEach((text, vi) => INDEX.push({ ref: `${display(b.n)} ${ci + 1}:${vi + 1}`, text, lower: ` ${text.toLowerCase().replace(/[^a-z' ]/g, ' ')} ` })));

// Verses people love most come first when many verses match.
const FAVOURITES = new Set([
  'Isaiah 41:10', 'Philippians 4:6', 'Philippians 4:7', 'Philippians 4:13', 'Psalm 23:1', 'Psalm 23:4', 'Jeremiah 29:11', 'John 14:27', 'Joshua 1:9',
  'Matthew 11:28', 'Proverbs 3:5', 'Romans 8:28', 'Psalm 46:1', 'Isaiah 40:31', '1 Peter 5:7', 'Psalm 34:18', 'Jeremiah 30:17', 'Psalm 121:2',
  'John 3:16', '2 Timothy 1:7', 'Psalm 30:5', 'Matthew 5:4', 'Psalm 147:3', 'James 5:16', 'James 1:5', 'Psalm 4:8', 'Isaiah 26:3',
]);

/** Search by reference or by words. Every word (or one of its King James equivalents) must appear. */
export function search(q: string, limit = 25): Verse[] {
  const direct = lookup(q);
  if (direct) return [direct];
  const words = (q ?? '').toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter((w) => w.length > 2).slice(0, 5);
  if (!words.length) return [];
  const groups = words.map((w) => WORDS[w] ?? [w]);
  const hits: { v: (typeof INDEX)[number]; score: number }[] = [];
  for (const v of INDEX) {
    let ok = true;
    let score = 0;
    for (const g of groups) {
      const found = g.some((w) => v.lower.includes(` ${w} `));
      if (!found) {
        ok = false;
        break;
      }
      score += 1;
    }
    if (ok) hits.push({ v, score: score + (FAVOURITES.has(v.ref) ? 10 : 0) - v.text.length / 400 });
  }
  return hits
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((h) => ({ ref: h.v.ref, text: h.v.text }));
}

// Verses to offer the host first, by what the circle is about.
const TOPICS: { words: RegExp; refs: string[] }[] = [
  { words: /surg|operation|hospital|sick|ill|heal|health|cancer|doctor|recover|disease|pain/i, refs: ['Isaiah 41:10', 'Jeremiah 30:17', 'Psalm 23:4', 'Psalm 147:3', 'James 5:15', 'Exodus 15:26', 'Psalm 41:3', 'Philippians 4:6-7'] },
  { words: /exam|study|school|college|test|result|university|interview/i, refs: ['James 1:5', 'Proverbs 3:5-6', 'Philippians 4:13', 'Proverbs 2:6', 'Isaiah 41:10', 'Psalm 32:8'] },
  { words: /job|work|money|business|career|debt|provision|financ/i, refs: ['Philippians 4:19', 'Matthew 6:33', 'Proverbs 16:3', 'Psalm 37:5', 'Deuteronomy 8:18', 'Colossians 3:23'] },
  { words: /marri|wedding|husband|wife|family|home|parent|child|kid|son|daughter/i, refs: ['1 Corinthians 13:4-7', 'Joshua 24:15', 'Ephesians 4:2-3', 'Colossians 3:14', 'Psalm 127:1', 'Proverbs 22:6'] },
  { words: /baby|pregnan|birth|womb/i, refs: ['Psalm 139:13-14', 'Psalm 127:3', 'Jeremiah 1:5', '1 Samuel 1:27', 'Isaiah 41:10'] },
  { words: /grief|griev|loss|death|died|passed|funeral|mourn|memorial/i, refs: ['Matthew 5:4', 'Psalm 34:18', 'Revelation 21:4', 'John 11:25', 'Psalm 147:3', '2 Corinthians 1:3-4'] },
  { words: /anx|worry|fear|stress|peace|depress|panic|mind/i, refs: ['Philippians 4:6-7', 'John 14:27', '1 Peter 5:7', 'Isaiah 26:3', 'Matthew 11:28', '2 Timothy 1:7'] },
  { words: /travel|journey|trip|flight|move|moving|abroad|visa/i, refs: ['Psalm 121:7-8', 'Joshua 1:9', 'Deuteronomy 31:6', 'Psalm 91:11', 'Isaiah 43:2', 'Proverbs 3:6'] },
  { words: /christmas|advent|nativity|december/i, refs: ['Isaiah 9:6', 'Luke 2:10-11', 'Luke 2:14', 'John 1:14', 'Matthew 1:23', 'John 3:16'] },
  { words: /church|youth|ministry|mission|revival|pray/i, refs: ['Matthew 18:20', 'Hebrews 10:24-25', 'James 5:16', 'Acts 2:42', 'Colossians 3:16', '1 Thessalonians 5:16-18'] },
  { words: /world|war|nation|country|peace on earth/i, refs: ['Psalm 46:9-10', 'Isaiah 2:4', 'Matthew 5:9', '2 Chronicles 7:14', 'Romans 12:18'] },
];
const GENERAL = ['Philippians 4:6-7', 'Isaiah 41:10', 'Jeremiah 29:11', 'Psalm 46:1', 'Matthew 18:20', 'James 5:16', 'Romans 8:28', 'Numbers 6:24-26'];

export function suggest(about: string, limit = 8): Verse[] {
  const refs = TOPICS.filter((t) => t.words.test(about ?? '')).flatMap((t) => t.refs);
  const out: Verse[] = [];
  for (const r of [...refs, ...GENERAL]) {
    const v = lookup(r);
    if (v && !out.some((o) => o.ref === v.ref)) out.push(v);
    if (out.length >= limit) break;
  }
  return out;
}

/** Every reference the suggestions use, so a test can check they all exist. */
export const SUGGESTED_REFS = [...TOPICS.flatMap((t) => t.refs), ...GENERAL];
