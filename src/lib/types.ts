export type Tradition = 'catholic' | 'protestant' | 'christian';

export type FamilyMember = {
  id: string;
  name: string;
  relation: string;
};

export type Profile = {
  name: string;
  family: FamilyMember[];
  intentions: string[];
  tradition: Tradition;
  onboarded: boolean;
  morningReminderHour: number; // 0-23, local time
  /** Language the prayers are written and spoken in (the app itself stays in English). Default 'en'. */
  language?: string;
  /** The night (YYYY-MM-DD) the one free bedtime prayer was used. */
  freeNightUsed?: string;
  /** Nights (YYYY-MM-DD) a bedtime prayer was played, newest last, for the streak. */
  prayedNights?: string[];
  /** Streak milestones already celebrated (3, 7, 14…). */
  celebrated?: number[];
  /** The day (YYYY-MM-DD) the one free "Pray now" of the day was used. */
  freeNowUsed?: string;
  /** The voice prayers are read in (Premium). */
  voice?: VoiceChoice;
  /** Optional, e.g. '25-34'. Only counted in total on our side, never shown to anyone. */
  ageRange?: string;
  /** Nights each child finished their bedtime prayer, by child (lower-case name), for parents to see. */
  kidsNights?: Record<string, string[]>;
  /** The first day (YYYY-MM-DD) Joanna was opened; the first two weeks of verses start from here. */
  startedOn?: string;
  /** Bedtime prayers heard to the end, by night (YYYY-MM-DD): seconds listened. For the three-night recap. */
  heardNights?: Record<string, number>;
  /** Shown the three-night recap already. */
  recapShown?: boolean;
  /** Private journal entries, newest first. */
  journal?: JournalEntry[];
};

export type JournalEntry = {
  id: string;
  text: string;
  /** The prompt it answers, if any ("What are you thankful for today?"). */
  prompt?: string;
  createdAt: string;
  updatedAt?: string;
};

export type Visibility = 'private' | 'family' | 'public';

export type PrayerRequest = {
  id: string;
  title: string;
  details?: string;
  forWhom: string[]; // 'me' or family member ids
  date?: string; // ISO date, optional
  visibility: Visibility;
  includeTonight: boolean;
  status: 'open' | 'answered';
  answeredNote?: string;
  answeredAt?: string;
  createdAt: string;
  inviteToken?: string;
  prayedCount: number;
  prayedNames: string[];
};

export type PrayerKind = 'night' | 'morning' | 'now' | 'sleep' | 'kids';

/** Voices a Premium listener can choose; 'joanna' is the default. */
export type VoiceChoice = 'joanna' | 'samuel' | 'grace';

export type GeneratedPrayer = {
  kind: PrayerKind;
  script: string;
  audioUrl: string | null;
  // Set when the typed situation looked like a crisis: show help first.
  safety?: { crisis: true; message: string; resources: { label: string; phone?: string; url?: string }[] };
};
