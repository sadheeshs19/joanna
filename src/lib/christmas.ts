// The Christmas look for "24 Nights to Christmas": pine green and gold with gentle snow,
// a Christmas app icon, and Christmas verse cards.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAppIconName, setAlternateAppIcon, supportsAlternateIcons } from 'expo-alternate-app-icons';

import { nightKey } from './api';

export const Xmas = {
  pine: '#1F3D2E',
  pineDeep: '#142A20',
  pineRaised: '#2B4D3B',
  pineBorder: '#3B5F4B',
  gold: '#E9C46A',
  goldSoft: '#D8C08A',
  cream: '#F6F1E4',
  creamSoft: '#C9D6C4',
  berry: '#B8242C',
  red: '#A3222B',
  redDeep: '#7A1820',
  redBorder: '#B8474E',
} as const;

function monthDay(day = nightKey()) {
  const [, m, d] = day.split('-').map(Number);
  return { m, d };
}

/** The festive look: from 26 November, through the 24 nights, to Christmas night (25 December). */
export function isChristmasLook(day = nightKey()) {
  const { m, d } = monthDay(day);
  return (m === 11 && d >= 26) || (m === 12 && d <= 25);
}

/** Christmas night itself. */
export function isChristmasDay(day = nightKey()) {
  const { m, d } = monthDay(day);
  return m === 12 && d === 25;
}

/** When the Christmas icon and verse cards are offered: 26 November to 6 January (Epiphany). */
export function isChristmasSeason(day = nightKey()) {
  const { m, d } = monthDay(day);
  return (m === 11 && d >= 26) || m === 12 || (m === 1 && d <= 6);
}

// ---- App icon ------------------------------------------------------------------------
export const ICON = 'Christmas';
export const iconSwitchSupported = supportsAlternateIcons;

export function christmasIconOn() {
  try {
    return getAppIconName() === ICON;
  } catch {
    return false;
  }
}

/** Switch to (or back from) the Christmas icon. Returns whether it is now on. */
export async function setChristmasIcon(on: boolean) {
  await setAlternateAppIcon(on ? ICON : null);
  await AsyncStorage.setItem(ASKED_KEY, '1').catch(() => {});
  return on;
}

const ASKED_KEY = 'joanna.christmas.iconAsked.v1';
/** Whether to suggest the Christmas icon on the home screen (once, in season). */
export async function shouldSuggestIcon() {
  if (!iconSwitchSupported || !isChristmasSeason() || christmasIconOn()) return false;
  return (await AsyncStorage.getItem(ASKED_KEY).catch(() => '1')) !== '1';
}
export const dismissIconSuggestion = () => AsyncStorage.setItem(ASKED_KEY, '1').catch(() => {});

/** After the season, quietly put the usual icon back. */
export async function restoreIconAfterSeason() {
  if (!iconSwitchSupported || isChristmasSeason() || !christmasIconOn()) return;
  await setAlternateAppIcon(null).catch(() => {});
  await AsyncStorage.removeItem(ASKED_KEY).catch(() => {}); // ask again next year
}

// ---- The campaign welcome ------------------------------------------------------------
const WELCOME_KEY = 'joanna.christmas.welcomeSeen';
const seasonYear = (day = nightKey()) => (day.slice(5, 7) === '01' ? Number(day.slice(0, 4)) - 1 : Number(day.slice(0, 4)));

/** Show the "24 Nights to Christmas" welcome once each season, from 26 November to 24 December. */
export async function shouldShowWelcome(day = nightKey()) {
  const { m, d } = monthDay(day);
  if (!((m === 11 && d >= 26) || (m === 12 && d <= 24))) return false;
  return (await AsyncStorage.getItem(`${WELCOME_KEY}.${seasonYear(day)}`).catch(() => '1')) !== '1';
}
export const markWelcomeSeen = (day = nightKey()) => AsyncStorage.setItem(`${WELCOME_KEY}.${seasonYear(day)}`, '1').catch(() => {});
