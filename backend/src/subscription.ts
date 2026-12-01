// Checks Joanna Premium with RevenueCat, so a prayer request can't simply claim to be from a subscriber.
//
// Set REVENUECAT_SECRET_KEY (RevenueCat → Project settings → API keys → a secret key, "sk_…") to turn
// the check on. Without it, nothing changes: the server trusts what the app says, as before.
//
// It is built not to slow prayers down:
//  - the app only asks for the check when it already believes it has Premium;
//  - answers are kept in memory (a subscriber for 30 minutes, or until the subscription ends);
//  - RevenueCat gets at most 1.5 seconds, and if it can't answer, a subscriber is not locked out.

const SECRET = (process.env.REVENUECAT_SECRET_KEY ?? '').trim();
const ENTITLEMENT = 'premium';
const TIMEOUT_MS = 1500;
const SUBSCRIBER_TTL = 30 * 60_000;
const NOT_SUBSCRIBER_TTL = 5 * 60_000;
const MAX_CACHED = 50_000;

export const subscriptionCheckOn = SECRET.length > 0;

/** Apps before 1.2.1 don't send their RevenueCat id; keep trusting them until this is set to "off". */
export const trustOldApps = (process.env.TRUST_OLD_APPS ?? 'on').trim().toLowerCase() !== 'off';

/** A RevenueCat app user id as the app sends it (anonymous ids look like "$RCAnonymousID:…"). */
export function isRcUser(id: unknown): id is string {
  return typeof id === 'string' && /^[\w$:.@-]{1,120}$/.test(id);
}

type Entitlement = { expires_date?: string | null; grace_period_expires_date?: string | null };

/** Whether RevenueCat's subscriber answer has an active "premium", and until when. */
export function readPremium(body: unknown, now = Date.now()): { premium: boolean; until: number | null } {
  const ent = (body as { subscriber?: { entitlements?: Record<string, Entitlement> } })?.subscriber?.entitlements?.[ENTITLEMENT];
  if (!ent) return { premium: false, until: null };
  if (ent.expires_date === null || ent.expires_date === undefined) return { premium: true, until: null }; // lifetime
  const ends = Math.max(Date.parse(ent.expires_date) || 0, Date.parse(ent.grace_period_expires_date ?? '') || 0);
  return ends > now ? { premium: true, until: ends } : { premium: false, until: null };
}

const cache = new Map<string, { premium: boolean; until: number }>();
const asking = new Map<string, Promise<boolean | null>>();

/** true / false from RevenueCat, or null when it couldn't be asked (no key, slow, or down). */
export async function hasPremium(rcUser: string, fetchImpl: typeof fetch = fetch, secret = SECRET): Promise<boolean | null> {
  if (!secret) return null;
  const now = Date.now();
  const hit = cache.get(rcUser);
  if (hit && hit.until > now) return hit.premium;
  const running = asking.get(rcUser);
  if (running) return running;

  const job = (async () => {
    try {
      const res = await fetchImpl(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(rcUser)}`, {
        headers: { authorization: `Bearer ${secret}`, accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) return null;
      const { premium, until } = readPremium(await res.json(), now);
      if (cache.size >= MAX_CACHED) cache.clear();
      cache.set(rcUser, {
        premium,
        until: premium ? Math.min(now + SUBSCRIBER_TTL, until ?? Infinity) : now + NOT_SUBSCRIBER_TTL,
      });
      return premium;
    } catch {
      return null;
    } finally {
      asking.delete(rcUser);
    }
  })();
  asking.set(rcUser, job);
  return job;
}

/**
 * Whether a prayer request comes from a Joanna Premium subscriber.
 *  - claimed: what the app says (older apps don't say, and count as claiming it)
 *  - rcUser: the RevenueCat id the app sent, if any
 */
export async function isSubscriber(
  claimed: boolean,
  rcUser: unknown,
  check: (id: string) => Promise<boolean | null> = hasPremium,
  on = subscriptionCheckOn,
  trustOld = trustOldApps,
): Promise<boolean> {
  if (!on) return claimed;
  if (!isRcUser(rcUser)) return trustOld ? claimed : false;
  if (!claimed) return false; // the app knows it has no subscription: nothing to ask
  const answer = await check(rcUser);
  return answer ?? true; // RevenueCat couldn't answer: don't lock a subscriber out
}

/** For tests. */
export function clearSubscriptionCache() {
  cache.clear();
  asking.clear();
}
