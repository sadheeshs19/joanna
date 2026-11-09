import assert from 'node:assert/strict';
import { test } from 'node:test';

import { escapeHtml, renderInvitePage } from '../src/invite-page.ts';
import { buildPrompt, parsePrayerJson, type PrayerContext } from '../src/prayer.ts';
import { crisisResponse, looksLikeCrisis } from '../src/safety.ts';

const ctx: PrayerContext = {
  name: 'Sadheesh',
  tradition: 'protestant',
  intentions: ['Health', 'Family'],
  family: [{ name: 'Amma', relation: 'Mother' }],
  openRequests: [{ title: "Amma's surgery", details: 'Friday morning', forWhom: ['Amma'] }],
};

test('crisis words are caught', () => {
  for (const t of ['I want to die', 'thinking about suicide', "I don't want to wake up tomorrow", 'I want to hurt myself', 'my husband hits me']) {
    assert.equal(looksLikeCrisis(t), true, t);
  }
});

test('ordinary worries are not flagged as crisis', () => {
  for (const t of ['I have a job interview and I am nervous', 'Amma has surgery on Friday', 'I am dying to see my family', "Can't sleep before my exam"]) {
    assert.equal(looksLikeCrisis(t), false, t);
  }
});

test('crisis response always offers a helpline link', () => {
  const r = crisisResponse('US');
  assert.equal(r.crisis, true);
  assert.ok(r.resources.some((x) => x.phone === '988'));
  assert.ok(r.resources.some((x) => x.url?.includes('findahelpline')));
});

test('prompt names the family and requests, and matches the tradition', () => {
  const { system, user } = buildPrompt('night', ctx);
  assert.match(user, /Amma \(Mother\)/);
  assert.match(user, /Amma's surgery/);
  assert.match(system, /do not mention Mary/);
  const cath = buildPrompt('night', { ...ctx, tradition: 'catholic' });
  assert.match(cath.system, /Mary or the saints/);
});

test('typed situation is quoted, trimmed and stripped of markup', () => {
  const { user } = buildPrompt('now', ctx, '<b>Interview</b> today '.repeat(100));
  assert.ok(!user.includes('<b>'));
  assert.ok(user.length < 2500);
});

test('prayer JSON is parsed, with a plain-text fallback', () => {
  assert.deepEqual(parsePrayerJson('{"crisis": false, "prayer": "Lord, watch over us. Amen."}'), { crisis: false, prayer: 'Lord, watch over us. Amen.' });
  assert.deepEqual(parsePrayerJson('Here you go:\n{"crisis":true,"prayer":"Hold her close. Amen."}'), { crisis: true, prayer: 'Hold her close. Amen.' });
  assert.deepEqual(parsePrayerJson('Lord, thank you. Amen.'), { crisis: false, prayer: 'Lord, thank you. Amen.' });
});

test('invite page escapes what people type', () => {
  assert.equal(escapeHtml(`<script>"x"</script>`), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  const html = renderInvitePage({
    token: 'abcDEF123456',
    fromName: '<img src=x>',
    title: 'Mom <surgery>',
    details: null,
    status: 'open',
    answeredNote: null,
    count: 3,
    justPrayed: false,
    appStoreUrl: 'https://joannaprayer.com',
  });
  assert.ok(!html.includes('<img src=x>'));
  assert.ok(html.includes('Mom &lt;surgery&gt;'));
  assert.ok(html.includes('3 people have prayed'));
  assert.ok(html.includes('action="/p/abcDEF123456/prayed"'));
});

test('unspoken invite hides details', () => {
  const html = renderInvitePage({
    token: 'abcDEF123456',
    fromName: 'Sadheesh',
    title: null,
    details: 'secret details',
    status: 'open',
    answeredNote: null,
    count: 0,
    justPrayed: false,
    appStoreUrl: 'https://joannaprayer.com',
  });
  assert.ok(!html.includes('secret details'));
  assert.ok(html.includes('going through something'));
});
