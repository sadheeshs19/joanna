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
