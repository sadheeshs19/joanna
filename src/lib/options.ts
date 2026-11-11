import type { Tradition } from './types';

export const INTENTIONS = ['Health', 'Family', 'Work', 'Peace', 'Marriage', 'Provision', 'Guidance', 'Faith'];
export const TRADITIONS: { id: Tradition; label: string }[] = [
  { id: 'catholic', label: 'Catholic' },
  { id: 'protestant', label: 'Protestant' },
  { id: 'christian', label: 'Just Christian' },
];
