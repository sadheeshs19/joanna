import type { Tradition } from './types';

export const INTENTIONS = ['Health', 'Family', 'Work', 'Peace', 'Marriage', 'Provision', 'Guidance', 'Faith'];
export const TRADITIONS: { id: Tradition; label: string }[] = [
  { id: 'catholic', label: 'Catholic' },
  { id: 'protestant', label: 'Protestant' },
  { id: 'christian', label: 'Just Christian' },
];

// Languages the prayers can be written and spoken in. The app's own screens stay in English.
export const LANGUAGES: { id: string; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
  { id: 'pt', label: 'Português' },
  { id: 'fil', label: 'Filipino' },
  { id: 'hi', label: 'हिन्दी' },
  { id: 'ta', label: 'தமிழ்' },
  { id: 'ml', label: 'മലയാളം' },
  { id: 'te', label: 'తెలుగు' },
  { id: 'fr', label: 'Français' },
  { id: 'kn', label: 'ಕನ್ನಡ' },
  { id: 'mr', label: 'मराठी' },
  { id: 'bn', label: 'বাংলা' },
  { id: 'ko', label: '한국어' },
  { id: 'id', label: 'Bahasa Indonesia' },
  { id: 'vi', label: 'Tiếng Việt' },
  { id: 'zh', label: '中文' },
  { id: 'sw', label: 'Kiswahili' },
  { id: 'af', label: 'Afrikaans' },
  { id: 'de', label: 'Deutsch' },
  { id: 'it', label: 'Italiano' },
  { id: 'pl', label: 'Polski' },
  { id: 'nl', label: 'Nederlands' },
  { id: 'ro', label: 'Română' },
  { id: 'ru', label: 'Русский' },
  { id: 'uk', label: 'Українська' },
];
