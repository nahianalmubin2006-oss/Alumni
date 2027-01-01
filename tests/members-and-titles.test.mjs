import test from 'node:test';
import assert from 'node:assert/strict';
import { hasJoined, isMentor } from '../src/utils/hasJoined.ts';
import { pageTitle } from '../src/utils/pageTitle.ts';

test('profiles gathered from public sources are never offered as mentors', () => {
  assert.equal(isMentor({ userId: 'usr-du-eee-someone', mentorshipOpen: true }), false);
  assert.equal(isMentor({ mentorshipOpen: true }), false);
  assert.equal(isMentor({ userId: 'Xk29fjQ', mentorshipOpen: false }), false);
  assert.equal(isMentor({ userId: 'Xk29fjQ' }), true);
  assert.equal(hasJoined({ userId: '' }), false);
});

test('every page names itself in the browser tab', () => {
  assert.equal(pageTitle('universities', {}), 'Universities of Bangladesh | AlumniSphere');
  assert.equal(pageTitle('universityDetail', { name: 'University of Dhaka' }), 'University of Dhaka (DU) alumni | AlumniSphere');
  assert.equal(pageTitle('departmentBatch', { dept: 'Physics', uni: 'University of Dhaka', batch: '2012' }), 'Physics, DU, 2012 | AlumniSphere');
  assert.ok(pageTitle('home', {}).startsWith('AlumniSphere |'));
});
