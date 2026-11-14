// The sky at the top of Home follows the time of day: peach dawn, soft blue day, sunset lavender,
// starry navy night. The tonight card and the verse card take their colours from it.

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

const PAGE = '#F3ECE2';

const SKIES: Record<Sky['name'], Omit<Sky, 'name'>> = {
  dawn: {
    top: ['#F7C9A8', '#F3D9C4', PAGE],
    text: '#3B2A1A',
    textSoft: '#7A4E35',
    card: ['#6B5B95', '#2E3550'],
    cardSoft: '#D9D2F0',
    stars: false,
    verseBg: '#FFF7EE',
    verseAccent: '#B0603A',
  },
  day: {
    top: ['#BFD7F2', '#DCE6F0', PAGE],
    text: '#22324A',
    textSoft: '#4A6382',
    card: ['#4A5A92', '#2E3550'],
    cardSoft: '#C9D3EE',
    stars: false,
    verseBg: '#F3F7FC',
    verseAccent: '#3F6FA8',
  },
  evening: {
    top: ['#D9B8E0', '#EBD6DF', PAGE],
    text: '#3A2440',
    textSoft: '#7A5578',
    card: ['#5B4B8A', '#2E3550'],
    cardSoft: '#D9D2F0',
    stars: true,
    verseBg: '#FBF3F7',
    verseAccent: '#8A4F7D',
  },
  night: {
    top: ['#2B3366', '#5A5F8C', PAGE],
    text: '#F4F1EA',
    textSoft: '#C9CFEE',
    card: ['#2B3366', '#1C2140'],
    cardSoft: '#C9CFEE',
    stars: true,
    verseBg: '#F2F1FA',
    verseAccent: '#4A4F8A',
  },
};

/** The sky for a time: dawn 5–10, day 10–16, evening 16–20, night 20–5. */
export function skyAt(d = new Date()): Sky {
  const h = d.getHours();
  const name: Sky['name'] = h >= 5 && h < 10 ? 'dawn' : h >= 10 && h < 16 ? 'day' : h >= 16 && h < 20 ? 'evening' : 'night';
  return { name, ...SKIES[name] };
}
