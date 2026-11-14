import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import Purchases, { type CustomerInfo, type PurchasesPackage } from 'react-native-purchases';

import { setPremiumForPrayers } from './api';

// RevenueCat: create an entitlement called "premium" and an offering with
// yearly ($49.99) and monthly ($9.99) packages, each with a 7-day free trial.
const ENTITLEMENT = 'premium';
const IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? '';
const ANDROID_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? '';

type PurchaseState = {
  configured: boolean;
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
  const [packages, setPackages] = useState<PurchasesPackage[]>([]);

  useEffect(() => {
    if (!configured) return;
    Purchases.configure({ apiKey });
    const listener = (info: CustomerInfo) => setIsPremium(hasPremium(info));
    Purchases.addCustomerInfoUpdateListener(listener);
    Purchases.getCustomerInfo().then(listener).catch(() => {});
    Purchases.getOfferings()
      .then((o) => setPackages(o.current?.availablePackages ?? []))
      .catch(() => {});
    return () => {
      Purchases.removeCustomerInfoUpdateListener(listener);
    };
  }, [apiKey, configured]);

  const purchase = useCallback(async (pkg: PurchasesPackage) => {
    try {
      const { customerInfo } = await Purchases.purchasePackage(pkg);
      const ok = hasPremium(customerInfo);
      setIsPremium(ok);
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
    () => ({ configured, isPremium, packages, purchase, restore }),
    [configured, isPremium, packages, purchase, restore],
  );
  return <PurchaseContext.Provider value={value}>{children}</PurchaseContext.Provider>;
}

export function usePurchases() {
  const p = useContext(PurchaseContext);
  if (!p) throw new Error('usePurchases must be used inside PurchaseProvider');
  return p;
}
