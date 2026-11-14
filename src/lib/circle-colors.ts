// Each prayer circle has its own soft colour, so they are easy to tell apart.

export type CircleColor = { bg: string; icon: string; text: string };

const PALETTE: Record<string, CircleColor> = {
  rose: { bg: '#FBE3E0', icon: '#F4C3BC', text: '#7A2A24' },
  sage: { bg: '#E2EEDD', icon: '#C6DDBE', text: '#2F5A3E' },
  sky: { bg: '#E0ECF8', icon: '#BFD6EF', text: '#244B73' },
  apricot: { bg: '#FCE9D6', icon: '#F6CFA8', text: '#7A4520' },
  gold: { bg: '#FBF0D2', icon: '#F2DC9A', text: '#6B5212' },
  lavender: { bg: '#ECE4F6', icon: '#D6C8EE', text: '#4E3A75' },
  blush: { bg: '#FBE6EF', icon: '#F3C6D8', text: '#7A2E4F' },
  teal: { bg: '#DDF0EE', icon: '#B6E0DB', text: '#1F5A55' },
  ocean: { bg: '#DCE8F1', icon: '#B3CEE2', text: '#20486A' },
  pine: { bg: '#DDEBE2', icon: '#B9D6C4', text: '#1F4A33' },
};

const BY_SLUG: Record<string, keyof typeof PALETTE> = {
  sick: 'rose',
  peace: 'sage',
  exams: 'sky',
  family: 'apricot',
  work: 'gold',
  grief: 'lavender',
  children: 'blush',
  travel: 'teal',
  world: 'ocean',
  '24-nights': 'pine',
};

const ORDER = Object.keys(PALETTE) as (keyof typeof PALETTE)[];

/** A circle's colour: fixed for the ready-made circles, and steady for each private circle. */
export function circleColor(c: { id: string; slug?: string | null }): CircleColor {
  const named = c.slug ? BY_SLUG[c.slug] : undefined;
  if (named) return PALETTE[named];
  let h = 0;
  for (const ch of c.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[ORDER[h % ORDER.length]];
}
