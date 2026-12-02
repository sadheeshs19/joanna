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

import { isExpoToken, prayedMessage } from '../src/notify.js';

test('first two prayers are named, then a summary', () => {
  assert.deepEqual(prayedMessage({ count: 1, name: 'Grace', title: 'Final exam' }, null), { title: 'Grace prayed for you 🙏', body: 'For: Final exam' });
  assert.deepEqual(prayedMessage({ count: 2, name: 'Joseph', title: 'Final exam' }, new Date()), { title: 'Joseph also prayed for you 🙏', body: 'For: Final exam' });
  assert.deepEqual(prayedMessage({ count: 1, name: '', title: null }, null), { title: 'Someone prayed for you 🙏', body: 'For: your unspoken request' });
  const now = new Date('2026-11-12T10:00:00Z');
  const recent = new Date('2026-11-12T09:30:00Z');
  const old = new Date('2026-11-12T08:30:00Z');
  assert.equal(prayedMessage({ count: 3, name: 'A', title: 'Exams' }, recent, now), null);
  assert.equal(prayedMessage({ count: 3, name: 'A', title: 'Exams' }, old, now)?.title, '3 people have prayed for you 🙏');
  assert.equal(prayedMessage({ count: 5, name: 'A', title: 'Exams' }, recent, now)?.title, '5 people have prayed for you 🙏');
});

test('push token check', () => {
  assert.ok(isExpoToken('ExponentPushToken[abc123XYZ]'));
  assert.ok(!isExpoToken('hello'));
});

test('prayer language', () => {
  const base = { name: 'Misa', tradition: 'christian', intentions: [], family: [], openRequests: [] } as PrayerContext;
  assert.match(buildPrompt('night', base).system, /natural spoken English/);
  assert.match(buildPrompt('night', { ...base, language: 'ta' }).system, /Write the whole prayer in Tamil/);
  assert.match(buildPrompt('night', { ...base, language: 'xx' }).system, /natural spoken English/);
});

test('24 Nights to Christmas: only 1–24 December, theme reaches the night prompt', async () => {
  const { adventNight, guessNight } = await import('../src/advent.js');
  const { buildPrompt } = await import('../src/prayer.js');
  assert.equal(adventNight('2026-11-30'), null);
  assert.equal(adventNight('2026-12-25'), null);
  assert.equal(adventNight('2026-12-01')?.theme, 'Hope');
  assert.equal(adventNight('2026-12-24')?.passage, 'Luke 2:8-14');
  for (let d = 1; d <= 24; d++) assert.ok(adventNight(`2026-12-${String(d).padStart(2, '0')}`), `night ${d}`);
  // 10pm New York on 1 Dec is 03:00 UTC on 2 Dec; it should still count as 1 Dec.
  assert.equal(guessNight(new Date('2026-12-02T03:00:00Z')), '2026-12-01');
  const ctx = { name: 'Misa', tradition: 'christian' as const, intentions: [], family: [], openRequests: [] };
  assert.match(buildPrompt('night', ctx, undefined, adventNight('2026-12-08')).user, /night 8 of 24/);
  assert.doesNotMatch(buildPrompt('morning', ctx, undefined, adventNight('2026-12-08')).user, /24 Nights/);
  assert.doesNotMatch(buildPrompt('night', ctx).user, /24 Nights/);
});

test('kids prayer names the child and stays simple', () => {
  const { user } = buildPrompt('kids', { ...ctx, child: { name: 'Mia', relation: 'daughter' } });
  assert.match(user, /Mia \(daughter of/);
  assert.match(user, /child aged about 4 to 10/);
  assert.match(user, /about 230 words/);
});

test('sleep prayer opening includes requests and leaves the Amen to the reading', () => {
  const { user } = buildPrompt('sleep', ctx);
  assert.match(user, /falling asleep/);
  assert.match(user, /Do not end with "Amen"/);
});

test('voice choice falls back to the default voice', async () => {
  const { voiceChoice } = await import('../src/tts.ts');
  assert.equal(voiceChoice('samuel'), 'samuel');
  assert.equal(voiceChoice('nobody'), 'joanna');
  assert.equal(voiceChoice(undefined), 'joanna');
});

test('shared prayers use no names and pray as we', async () => {
  const { sharedContext } = await import('../src/prayer.ts');
  const shared = sharedContext({ tradition: 'catholic', language: 'es' });
  assert.equal(shared.name, '');
  assert.equal(shared.language, 'es');
  const { system, user } = buildPrompt('morning', shared);
  assert.match(system, /Never use a name/);
  assert.doesNotMatch(user, /Sadheesh|Amma/);
});

test('the first prayer at the end of setup is a one-minute sample', async () => {
  const sample = buildPrompt('night', ctx, undefined, null, { sample: true }).user;
  assert.match(sample, /about 130 words/);
  assert.match(sample, /one-minute taste/);
  assert.match(buildPrompt('night', ctx).user, /about 700 words/);
  // only a bedtime prayer can be a sample
  assert.doesNotMatch(buildPrompt('morning', ctx, undefined, null, { sample: true }).user, /about 130 words/);
  const { adventNight } = await import('../src/advent.js');
  const advent = buildPrompt('night', ctx, undefined, adventNight('2026-12-08'), { sample: true }).user;
  assert.match(advent, /one short sentence/);
  assert.doesNotMatch(advent, /night 8 of 24, and reflect/);
});
