import assert from 'node:assert/strict';
import { test } from 'node:test';

import { styleFor, withPauses } from '../src/tts.js';

test('bedtime prayers breathe between sentences and paragraphs', () => {
  const out = withPauses('Lord, we rest in you. Watch over Mia.\n\nGive us peace. Amen.', 'bedtime');
  assert.equal(out, 'Lord, we rest in you. [pause short] Watch over Mia. [pause long] Give us peace. [pause short] Amen.');
});

test('daytime prayers pause only between paragraphs; before = no pauses', () => {
  assert.equal(withPauses('Good morning. Be with us.\n\nAmen.', 'day'), 'Good morning. Be with us. [pause long] Amen.');
  assert.equal(withPauses('Anything.', 'flat'), null);
});

test('kinds map to reading styles', () => {
  assert.equal(styleFor('night'), 'bedtime');
  assert.equal(styleFor('sleep'), 'sleep');
  assert.equal(styleFor('morning'), 'day');
  assert.equal(styleFor('kids'), 'kids');
});

test('silence for the free voice matches its MP3 frames', async () => {
  const { mp3Silence } = await import('../src/tts.js');
  // An Edge-style frame header: MPEG-2 Layer III, 48 kbps, 24 kHz, mono.
  const like = Buffer.concat([Buffer.from([0xff, 0xf3, 0x64, 0xc4]), Buffer.alloc(140)]);
  const gap = mp3Silence(like, 1000);
  assert.equal(gap.length % 144, 0);
  assert.equal(gap.length / 144, 42); // 42 frames of 24 ms each
  assert.deepEqual([...gap.subarray(0, 4)], [0xff, 0xf3, 0x64, 0xc4]);
  assert.ok(gap.subarray(4, 144).every((b) => b === 0));
  assert.equal(mp3Silence(Buffer.from('not audio'), 1000).length, 0);
  assert.equal(mp3Silence(like, 0).length, 0);
});
