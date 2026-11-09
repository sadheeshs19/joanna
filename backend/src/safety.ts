// Crisis safety: if a typed situation suggests someone may be in danger,
// show real help before (and alongside) any prayer.

const CRISIS_PATTERNS: RegExp[] = [
  /\b(kill|hurt|harm|cut)\s+(myself|me)\b/i,
  /\b(suicid\w*|self[-\s]?harm)\b/i,
  /\bend\s+(my|it\s+all|my\s+own)\s*(life)?\b/i,
  /\b(want|wanna|going)\s+to\s+die\b/i,
  /\bdon'?t\s+want\s+to\s+(live|be\s+alive|wake\s+up)\b/i,
  /\bno\s+(reason|point)\s+(to|in)\s+living\b/i,
  /\b(overdose|take\s+all\s+(my|the)\s+pills)\b/i,
  /\b(he|she|they|my\s+\w+)\s+(hits?|beats?|chokes?)\s+me\b/i,
  /\b(being\s+)?(abused|raped)\b/i,
];

/** Fast first check, before any AI call. The model can also raise the flag. */
export function looksLikeCrisis(text: string | undefined | null): boolean {
  if (!text) return false;
  return CRISIS_PATTERNS.some((p) => p.test(text));
}

export type HelpResource = { label: string; phone?: string; url?: string };

export function crisisResponse(country?: string) {
  const resources: HelpResource[] = [];
  if (!country || country === 'US') resources.push({ label: '988 Suicide & Crisis Lifeline (US)', phone: '988' });
  if (!country || country === 'IN') resources.push({ label: 'Tele-MANAS (India)', phone: '14416' });
  resources.push({ label: 'Find a helpline in your country', url: 'https://findahelpline.com' });
  return {
    crisis: true as const,
    message:
      'What you wrote sounds really heavy. Please reach out to someone now: a crisis line, a trusted person, or your local emergency number if you are in danger. You can come back to your prayer anytime.',
    resources,
  };
}
