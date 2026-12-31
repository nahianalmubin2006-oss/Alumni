import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const people = read('src/data/notableAlumni.json');
const universities = read('src/data/universityInfo.json');

test('every well-known graduate has a source and a university in the directory', () => {
  assert.equal(new Set(people.map((p) => p.id)).size, people.length);
  for (const p of people) {
    assert.ok(p.name, p.id);
    assert.match(p.wikipedia, /^https:\/\/(en|bn)\.wikipedia\.org\/wiki\//, p.name);
    assert.ok(p.universities.length > 0, p.name);
    for (const u of p.universities) assert.ok(universities[u], `${p.name}: ${u}`);
    if (p.linkedin) assert.match(p.linkedin, /^https:\/\/www\.linkedin\.com\/in\/[^/]+\/$/, p.name);
  }
});

test('every photo exists and credits its source', () => {
  for (const p of people.filter((x) => x.photo)) {
    assert.ok(existsSync(new URL(`../public/people/${p.id}.webp`, import.meta.url)), p.name);
    assert.match(p.photo.page, /^https:\/\/commons\.wikimedia\.org\//, p.name);
  }
});
