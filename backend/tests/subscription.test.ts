import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clearSubscriptionCache, hasPremium, isRcUser, isSubscriber, readPremium } from '../src/subscription.ts';

const DAY = 24 * 3600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const answer = (ent: object | null) => ({ subscriber: { entitlements: ent ? { premium: ent } : {} } });
const fakeFetch = (body: object, calls: { n: number }, ok = true) =>
  (async () => {
    calls.n++;
    return { ok, json: async () => body } as Response;
  }) as unknown as typeof fetch;

test('reads an active, expired, lifetime and grace-period premium', () => {
  const now = Date.now();
  assert.equal(readPremium(answer({ expires_date: iso(now + DAY) }), now).premium, true);
  assert.equal(readPremium(answer({ expires_date: iso(now - DAY) }), now).premium, false);
  assert.equal(readPremium(answer({ expires_date: null }), now).premium, true);
  assert.equal(readPremium(answer({ expires_date: iso(now - DAY), grace_period_expires_date: iso(now + DAY) }), now).premium, true);
  assert.equal(readPremium(answer(null), now).premium, false);
  assert.equal(readPremium({}, now).premium, false);
});

test('RevenueCat ids are accepted, junk is not', () => {
  assert.equal(isRcUser('$RCAnonymousID:8a7f0c2d4e5b4f3a9c1d2e3f4a5b6c7d'), true);
  assert.equal(isRcUser('user_123'), true);
  assert.equal(isRcUser('../etc/passwd'), false);
  assert.equal(isRcUser(''), false);
  assert.equal(isRcUser(undefined), false);
});

test('a subscriber is asked once, then remembered', async () => {
  clearSubscriptionCache();
  const calls = { n: 0 };
  const f = fakeFetch(answer({ expires_date: iso(Date.now() + DAY) }), calls);
  assert.equal(await hasPremium('$RCAnonymousID:a1', f, 'sk_test'), true);
  assert.equal(await hasPremium('$RCAnonymousID:a1', f, 'sk_test'), true);
  assert.equal(calls.n, 1);
});

test('RevenueCat down or no key: unknown, not "no"', async () => {
  clearSubscriptionCache();
  const calls = { n: 0 };
  assert.equal(await hasPremium('$RCAnonymousID:b1', fakeFetch({}, calls, false), 'sk_test'), null);
  assert.equal(await hasPremium('$RCAnonymousID:b2', fakeFetch({}, calls), ''), null);
  const failing = (async () => {
    throw new Error('timeout');
  }) as unknown as typeof fetch;
  assert.equal(await hasPremium('$RCAnonymousID:b3', failing, 'sk_test'), null);
});

test('who counts as a subscriber', async () => {
  const yes = async () => true;
  const no = async () => false;
  const down = async () => null;
  const id = '$RCAnonymousID:c1';
  // check off: trust the app, as before
  assert.equal(await isSubscriber(true, undefined, no, false, true), true);
  assert.equal(await isSubscriber(false, id, yes, false, true), false);
  // check on
  assert.equal(await isSubscriber(true, id, yes, true, true), true);
  assert.equal(await isSubscriber(true, id, no, true, true), false); // claimed but not subscribed
  assert.equal(await isSubscriber(true, id, down, true, true), true); // RevenueCat down: not locked out
  assert.equal(await isSubscriber(false, id, yes, true, true), false); // the app says no: no lookup
  // older apps send no id
  assert.equal(await isSubscriber(true, undefined, no, true, true), true);
  assert.equal(await isSubscriber(true, undefined, no, true, false), false);
});
