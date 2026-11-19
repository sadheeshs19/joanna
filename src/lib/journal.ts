// The journal: private writing, with a gentle prompt that changes each day.
import { newId } from './store';
import type { JournalEntry, Profile } from './types';

export const PROMPTS = [
  'What are you thankful for today?',
  'Where did you see God today?',
  'What’s on your heart tonight?',
  'Who blessed you today, and how?',
  'What did today’s verse say to you?',
  'What do you want to tell God that you haven’t said out loud?',
  'What small moment from today do you want to remember?',
  'What are you hoping for this week?',
];

/** Today's prompt: the same all day, a different one each day. */
export function promptOfDay(d = new Date()) {
  const day = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86_400_000);
  return PROMPTS[((day % PROMPTS.length) + PROMPTS.length) % PROMPTS.length];
}

const MAX_ENTRIES = 1000;

export function withEntry(profile: Profile, text: string, prompt?: string): Partial<Profile> {
  const now = new Date().toISOString();
  const entry: JournalEntry = { id: newId(), text: text.trim().slice(0, 5000), prompt, createdAt: now };
  return { journal: [entry, ...(profile.journal ?? [])].slice(0, MAX_ENTRIES) };
}
export function withEdit(profile: Profile, id: string, text: string): Partial<Profile> {
  const now = new Date().toISOString();
  return { journal: (profile.journal ?? []).map((e) => (e.id === id ? { ...e, text: text.trim().slice(0, 5000), updatedAt: now } : e)) };
}
export function withoutEntry(profile: Profile, id: string): Partial<Profile> {
  return { journal: (profile.journal ?? []).filter((e) => e.id !== id) };
}

export const wroteToday = (profile: Profile) => (profile.journal ?? []).some((e) => new Date(e.createdAt).toDateString() === new Date().toDateString());
