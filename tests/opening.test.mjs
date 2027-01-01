import test from 'node:test';
import assert from 'node:assert/strict';
import { openingTime } from '../src/opening.ts';

test('the opening is longest the first time and never holds up someone already inside', () => {
  const first = openingTime(false, false, true);
  const back = openingTime(true, false, true);
  assert.ok(first > back && back > 0);
  assert.ok(first < 3000, 'people start leaving after three seconds');
  assert.equal(openingTime(true, true, true), 0);
  assert.ok(openingTime(false, false, false) < first);
});
