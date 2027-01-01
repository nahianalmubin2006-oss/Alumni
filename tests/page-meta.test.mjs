import test from 'node:test';
import assert from 'node:assert/strict';
import info from '../src/data/universityInfo.json' with { type: 'json' };
import { isListed, pageDescription, universityAt, universityPath } from '../src/utils/pageMeta.ts';

test('every university has an address of its own that leads back to it', () => {
  const names = Object.keys(info);
  assert.equal(new Set(names.map(universityPath)).size, names.length);
  for (const name of names) assert.equal(universityAt(universityPath(name)), name);
  assert.equal(universityAt('/universities/view'), undefined);
  assert.equal(universityPath('A university added later'), '');
});

test('profiles and private pages stay out of search engines', () => {
  for (const page of ['alumniProfile', 'account', 'my-batch', 'search', 'notFound', 'admin-login']) assert.equal(isListed(page), false, page);
  for (const page of ['home', 'universities', 'universityDetail', 'alumni']) assert.equal(isListed(page), true, page);
});

test('a description says which university it is about', () => {
  assert.match(pageDescription('universityDetail', { name: 'University of Dhaka' }), /University of Dhaka \(DU\).*1921/);
  assert.ok(pageDescription('home', {}).startsWith('AlumniSphere'));
});
