import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CARD, deepen, finishOf } from '../src/card/drawCard.ts';

test('the card has the size of a bank card', () => {
  assert.ok(Math.abs(CARD.width / CARD.height - 85.6 / 53.98) < 0.001);
});

test('every logo colour becomes dark enough for pale letters', () => {
  const light = (hex) => { const [r, g, b] = [1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const colours = Object.values(JSON.parse(readFileSync(new URL('../src/data/logoColors.json', import.meta.url), 'utf8')));
  for (const colour of [...colours, '#ffffff', 'nonsense']) {
    assert.ok(light(deepen(colour)) < 0.08, colour);
    assert.match(finishOf('campus', colour).quiet, /^#[0-9a-f]{6}$/);
  }
});

test('the card claims nothing that is not so', () => {
  const source = readFileSync(new URL('../src/card/drawCard.ts', import.meta.url), 'utf8');
  assert.match(source, /Not issued by the university/);
  assert.doesNotMatch(source, /gov\.bd|SECURE|OFFICIAL/i);
});
