import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_ALUMNI } from '../src/data/initialData.ts';
import { uniquePeople } from '../src/utils/uniquePeople.ts';

test('one person with two records is listed once, with the newest details', () => {
  const rows = uniquePeople([
    { id: 'old', userId: 'u1', email: 'a@example.com', updatedAt: '2026-01-01', jobRole: 'Old job' },
    { id: 'u1', userId: 'u1', email: 'A@example.com', updatedAt: '2026-02-01', jobRole: 'New job' },
    { id: 'u2', email: 'b@example.com' },
    { id: 'u3' },
  ]);
  assert.deepEqual(rows.map((r) => r.id), ['u1', 'u2', 'u3']);
  assert.equal(rows[0].jobRole, 'New job');
});

test('no seeded graduate is hidden as a duplicate', () => {
  assert.equal(uniquePeople(INITIAL_ALUMNI).length, INITIAL_ALUMNI.length);
});
