import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';
import { Linking, Platform, Share } from 'react-native';

// Sharing Joanna and asking for a rating.

export const STORE_LINK =
  Platform.OS === 'android' ? 'https://play.google.com/store/apps/details?id=com.joannaprayer.app' : 'https://apps.apple.com/app/id6833011607';

const REVIEW_PAGE =
  Platform.OS === 'android' ? 'market://details?id=com.joannaprayer.app' : 'https://apps.apple.com/app/id6833011607?action=write-review';

/** "Share Joanna": the phone's share sheet (WhatsApp, Messages, Instagram, email…) with a ready message. */
export function shareJoanna() {
  return Share.share({
    message: `I've been using Joanna, a bedtime prayer app that prays for my family by name every night. I think you'd love it 🕯 ${STORE_LINK}`,
  }).catch(() => {});
}

/** "Rate Joanna": straight to the store's review page. */
export function rateJoanna() {
  return Linking.openURL(REVIEW_PAGE).catch(() => Linking.openURL(STORE_LINK).catch(() => {}));
}

const ASKED_KEY = 'joanna.review.asked';

/**
 * Ask once, after someone has prayed three nights in a row: the store's own rating sheet,
 * which people can dismiss. Never asks again on this phone.
 */
export async function maybeAskForReview() {
  try {
    if (await AsyncStorage.getItem(ASKED_KEY)) return;
    if (!(await StoreReview.hasAction())) return;
    await AsyncStorage.setItem(ASKED_KEY, '1');
    await StoreReview.requestReview();
  } catch {
    // never let a rating prompt get in the way
  }
}
