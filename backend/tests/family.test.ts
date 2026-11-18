import assert from 'node:assert/strict';
import { test } from 'node:test';

import { familyStreak, inverseRelation, prayedForYou } from '../src/family.js';

test('relations read the other way', () => {
  assert.equal(inverseRelation('Son'), 'Parent');
  assert.equal(inverseRelation('Mother'), 'Child');
  assert.equal(inverseRelation('Sister'), 'Sibling');
  assert.equal(inverseRelation('Spouse'), 'Spouse');
  assert.equal(inverseRelation('Other'), null);
});

test('family streak counts nights in a row', () => {
  assert.equal(familyStreak(['2026-11-16', '2026-11-17', '2026-11-18'], '2026-11-18'), 3);
  // nobody yet tonight: last night's run still counts
  assert.equal(familyStreak(['2026-11-16', '2026-11-17'], '2026-11-18'), 2);
  assert.equal(familyStreak(['2026-11-15', '2026-11-17'], '2026-11-18'), 1);
  assert.equal(familyStreak([], '2026-11-18'), 0);
});

test('prayed-for-you message', () => {
  assert.deepEqual(prayedForYou('Mum', "Dad's surgery."), { title: '🕯 Mum prayed for you tonight', body: "And for Dad's surgery." });
  assert.equal(prayedForYou('', null).title, '🕯 Someone in your family prayed for you tonight');
});
