import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import Purchases, { type CustomerInfo, type PurchasesPackage } from 'react-native-purchases';

import { setPremiumForPrayers, setPurchaseUser } from './api';

// RevenueCat: an entitlement called "premium" and an offering with yearly and monthly
// packages. The 7-day free trial is set on each subscription in App Store Connect
// (introductory offer) and Play Console (free trial offer); RevenueCat passes it through.
// Joanna needs a subscription to use: with no active "premium", the app shows the plans.
const ENTITLEMENT = 'premium';
const IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '';
const ANDROID_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? '';

type PurchaseState = {
  configured: boolean;
  /** True once RevenueCat has said whether this person has premium (so the app can ask them to subscribe). */
  checked: boolean;
  isPremium: boolean;
  packages: PurchasesPackage[];
  purchase: (pkg: PurchasesPackage) => Promise<boolean>;
  restore: () => Promise<boolean>;
};

const PurchaseContext = createContext<PurchaseState | null>(null);

function hasPremium(info: CustomerInfo | null) {
  return Boolean(info?.entitlements.active[ENTITLEMENT]);
}

export function PurchaseProvider({ children }: { children: ReactNode }) {
  const apiKey = Platform.OS === 'ios' ? IOS_KEY : Platform.OS === 'android' ? ANDROID_KEY : '';
  const configured = apiKey.length > 0;
  const [isPremium, setIsPremium] = useState(false);
  const [checked, setChecked] = useState(false);
  const [packages, setPackages] = useState<PurchasesPackage[]>([]);

  useEffect(() => {
    if (!configured) {
      setPurchaseUser(null);
      return;
    }
    Purchases.configure({ apiKey });
    Purchases.getAppUserID().then(setPurchaseUser).catch(() => setPurchaseUser(null));
    const listener = (info: CustomerInfo) => {
      setIsPremium(hasPremium(info));
      setChecked(true);
    };
    Purchases.addCustomerInfoUpdateListener(listener);
    // If RevenueCat can't answer (no connection and nothing saved on the phone), treat it as no
    // subscription: the plans show, with Restore, rather than the app opening unlocked.
    Purchases.getCustomerInfo().then(listener).catch(() => setChecked(true));
    const slow = setTimeout(() => setChecked(true), 12000);
    Purchases.getOfferings()
      .then((o) => setPackages(o.current?.availablePackages ?? []))
      .catch(() => {});
    return () => {
      clearTimeout(slow);
      Purchases.removeCustomerInfoUpdateListener(listener);
    };
  }, [apiKey, configured]);

  const purchase = useCallback(async (pkg: PurchasesPackage) => {
    try {
      const { customerInfo } = await Purchases.purchasePackage(pkg);
      const ok = hasPremium(customerInfo);
      setIsPremium(ok);
      setChecked(true);
      return ok;
    } catch {
      return false; // cancelled or failed
    }
  }, []);

  const restore = useCallback(async () => {
    if (!configured) return false;
    try {
      const info = await Purchases.restorePurchases();
      const ok = hasPremium(info);
      setIsPremium(ok);
      setChecked(true);
      return ok;
    } catch {
      return false;
    }
  }, [configured]);

  // Tell the prayer requests whether to use the premium voice.
  useEffect(() => {
    setPremiumForPrayers(isPremium);
  }, [isPremium]);

  const value = useMemo(
    () => ({ configured, checked, isPremium, packages, purchase, restore }),
    [configured, checked, isPremium, packages, purchase, restore],
  );
  return <PurchaseContext.Provider value={value}>{children}</PurchaseContext.Provider>;
}

/**
 * Whether the app must show the plans: no active subscription, once RevenueCat has answered.
 * A release build without a RevenueCat key is locked too, so a missing key never opens the app for free.
 */
export function useLocked() {
  const { configured, checked, isPremium } = usePurchases();
  if (__DEV__ || isPremium) return false;
  return !configured || checked;
}

export function usePurchases() {
  const p = useContext(PurchaseContext);
  if (!p) throw new Error('usePurchases must be used inside PurchaseProvider');
  return p;
}
