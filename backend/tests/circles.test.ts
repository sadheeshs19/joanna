import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lookup, search, suggest, SUGGESTED_REFS } from '../src/bible.js';
import { quickCheck } from '../src/moderation.js';

test('bible lookup and search', () => {
  const v = lookup('John 3:16');
  assert.ok(v && /God so loved the world/.test(v.text));
  assert.ok(lookup('Psalm 23:1-3'));
  assert.equal(lookup('Hezekiah 1:1'), null);
  assert.ok(search('peace').length > 0);
  assert.ok(suggest('my mother is sick').length > 0);
  for (const r of SUGGESTED_REFS) assert.ok(lookup(r), r);
});

test('moderation quick checks', () => {
  assert.equal(quickCheck('Praying for your mum tonight'), null);
  assert.equal(quickCheck('visit www.spam.com now'), 'block');
  assert.equal(quickCheck('I want to kill myself'), 'crisis');
});

import { buildPrompt } from '../src/prayer.js';
test('joined circles reach the night prayer only', () => {
  const ctx = { name: 'Ann', tradition: 'nondenominational', intentions: [], family: [], openRequests: [], circles: [{ title: 'Praying for Grandpa', verse: 'Psalm 23:1' }] } as never;
  const night = JSON.stringify(buildPrompt('night', ctx));
  assert.ok(night.includes('Praying for Grandpa') && night.includes('Psalm 23:1'));
  assert.ok(!JSON.stringify(buildPrompt('morning', ctx)).includes('Praying for Grandpa'));
});

import { codeVariants, newInviteCode } from '../src/circles.js';
test('invite codes are easy to type', () => {
  for (let i = 0; i < 50; i++) assert.match(newInviteCode(), /^[A-HJKMNP-Z2-9]{6}$/);
  assert.deepEqual(codeVariants(' k7pm 3x '), ['k7pm3x', 'K7PM3X']);
});
