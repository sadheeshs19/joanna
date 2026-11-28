// The sky at the top of Home follows the time of day: peach dawn, soft blue day, sunset lavender,
// a starry candlelit night. The tonight card and the verse card take their colours from it.

export type Sky = {
  name: 'dawn' | 'day' | 'evening' | 'night';
  /** Gradient at the top of Home, fading into the parchment page. */
  top: [string, string, string];
  /** Text over the sky (the date and greeting). */
  text: string;
  textSoft: string;
  /** The tonight card. */
  card: [string, string];
  cardSoft: string;
  stars: boolean;
  /** The verse card. */
  verseBg: string;
  verseAccent: string;
};

const PAGE = '#ECE7E1';

const SKIES: Record<Sky['name'], Omit<Sky, 'name'>> = {
  dawn: {
    top: ['#F7C9A8', '#F3D9C4', PAGE],
    text: '#2A221C',
    textSoft: '#7A4E35',
    card: ['#7A5A44', '#2A201A'],
    cardSoft: '#E6D3C0',
    stars: false,
    verseBg: '#FFF7EE',
    verseAccent: '#B0603A',
  },
  day: {
    top: ['#BFD7F2', '#DCE6F0', PAGE],
    text: '#22324A',
    textSoft: '#4A6382',
    card: ['#5E5248', '#2A201A'],
    cardSoft: '#DCCFC2',
    stars: false,
    verseBg: '#F3F7FC',
    verseAccent: '#3F6FA8',
  },
  evening: {
    top: ['#D9B8E0', '#EBD6DF', PAGE],
    text: '#3A2440',
    textSoft: '#7A5578',
    card: ['#6E4E48', '#2A201A'],
    cardSoft: '#E6D0C8',
    stars: true,
    verseBg: '#FBF3F7',
    verseAccent: '#8A4F7D',
  },
  night: {
    top: ['#1C1714', '#3A2E26', PAGE],
    text: '#F6EEE3',
    textSoft: '#D8C7B4',
    card: ['#362A22', '#1A1411'],
    cardSoft: '#D8C7B4',
    stars: true,
    verseBg: '#F2EADF',
    verseAccent: '#8A5A2E',
  },
};

/** The sky for a time: dawn 5–10, day 10–16, evening 16–20, night 20–5. */
export function skyAt(d = new Date()): Sky {
  const h = d.getHours();
  const name: Sky['name'] = h >= 5 && h < 10 ? 'dawn' : h >= 10 && h < 16 ? 'day' : h >= 16 && h < 20 ? 'evening' : 'night';
  return { name, ...SKIES[name] };
}
