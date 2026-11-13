// "24 Nights to Christmas": from 1 to 24 December, each night's prayer follows one step of the
// Christmas story. Works for every app version, because the theme is added on the server.

export type AdventNight = { night: number; theme: string; passage: string; focus: string };

const NIGHTS: Omit<AdventNight, 'night'>[] = [
  // Week 1 – Hope
  { theme: 'Hope', passage: 'Isaiah 9:2', focus: 'the people who walked in darkness have seen a great light; God brings light into dark places' },
  { theme: 'Waiting', passage: 'Isaiah 40:31', focus: 'those who wait on the Lord renew their strength; waiting with hope' },
  { theme: 'Hope', passage: 'Romans 15:13', focus: 'the God of hope filling us with joy and peace as we trust' },
  { theme: 'Waiting', passage: 'Psalm 130:5-6', focus: 'waiting for the Lord more than watchmen wait for the morning' },
  { theme: 'Promise', passage: 'Isaiah 7:14', focus: 'Immanuel, God with us; God keeps his promises' },
  { theme: 'Small beginnings', passage: 'Micah 5:2', focus: 'Bethlehem, small among the towns, chosen by God; God uses small and humble things' },
  { theme: 'Light', passage: 'John 1:5', focus: 'the light shines in the darkness and the darkness has not overcome it' },
  // Week 2 – Peace
  { theme: 'Peace', passage: 'Isaiah 9:6', focus: 'the child called Wonderful, Counsellor, Prince of Peace' },
  { theme: 'Peace', passage: 'John 14:27', focus: 'the peace Jesus gives, not as the world gives; untroubled hearts' },
  { theme: 'Peace', passage: 'Philippians 4:6-7', focus: 'bringing every worry to God and the peace that passes understanding guarding our hearts' },
  { theme: 'Trust', passage: 'Isaiah 26:3', focus: 'perfect peace for the mind that trusts in God' },
  { theme: 'Saying yes', passage: 'Luke 1:26-38', focus: 'Mary hearing the angel and trusting God with an uncertain future' },
  { theme: 'Faithfulness', passage: 'Matthew 1:18-24', focus: 'Joseph choosing to trust God and protect his family' },
  { theme: 'Friendship', passage: 'Luke 1:39-45', focus: 'Mary visiting Elizabeth; the gift of people who share our joy and our burdens' },
  // Week 3 – Joy
  { theme: 'Joy', passage: 'Luke 1:46-55', focus: 'Mary\'s song of praise; God lifts up the humble and fills the hungry' },
  { theme: 'Joy', passage: 'Zephaniah 3:17', focus: 'God rejoicing over his people with singing' },
  { theme: 'Strength', passage: 'Nehemiah 8:10', focus: 'the joy of the Lord as our strength' },
  { theme: 'Dawn', passage: 'Luke 1:78-79', focus: 'the dawn from on high visiting us, guiding our feet into the way of peace' },
  { theme: 'Joy', passage: 'Psalm 16:11', focus: 'the path of life and fullness of joy in God\'s presence' },
  { theme: 'The journey', passage: 'Luke 2:1-5', focus: 'Mary and Joseph travelling to Bethlehem; God with those who travel or are far from home' },
  { theme: 'Welcome', passage: 'Luke 2:7', focus: 'no room in the inn; making room for Jesus, and for the lonely and overlooked' },
  // Last nights – Love
  { theme: 'Love', passage: 'John 3:16', focus: 'God so loved the world that he gave his Son' },
  { theme: 'Love', passage: '1 John 4:9-10', focus: 'God showing his love by sending his Son; love that comes first' },
  { theme: 'Christmas Eve', passage: 'Luke 2:8-14', focus: 'the shepherds, the angels, good tidings of great joy, and peace on earth' },
];

/** Which of the 24 nights `day` (YYYY-MM-DD) is, or null outside 1–24 December. */
export function adventNight(day: string | undefined | null): AdventNight | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '');
  if (!m || m[2] !== '12') return null;
  const n = Number(m[3]);
  if (n < 1 || n > 24) return null;
  return { night: n, ...NIGHTS[n - 1] };
}

/**
 * The listener's night when the app did not send one (older versions).
 * Six hours behind UTC puts evenings from the Americas to Asia on the right date.
 */
export function guessNight(now = new Date()) {
  return new Date(now.getTime() - 6 * 3600_000).toISOString().slice(0, 10);
}
