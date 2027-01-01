import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { halfway, kilometres } from '../src/utils/geo.ts';

test('distances over the earth are right', () => {
  assert.ok(Math.abs(kilometres([23.73, 90.39], [43.7, -79.42]) - 12440) < 60);
  assert.equal(kilometres([23.7, 90.4], [23.7, 90.4]), 0);
});

test('the middle of a line lies equally far from both ends', () => {
  const [from, to] = [[23.7, 90.4], [-33.87, 151.2]];
  const middle = halfway(from, to);
  assert.ok(Math.abs(kilometres(from, middle) - kilometres(middle, to)) < 1);
});

test('every country of the directory has a place on the globe', () => {
  const points = JSON.parse(fs.readFileSync(new URL('../src/data/countryPoints.json', import.meta.url), 'utf8'));
  for (const name of ['bangladesh', 'unitedstates', 'unitedkingdom', 'canada', 'australia', 'singapore', 'malaysia', 'saudiarabia', 'unitedarabemirates', 'turkiye']) {
    assert.equal(points[name]?.length, 2, name);
  }
});
