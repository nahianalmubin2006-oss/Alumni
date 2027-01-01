import test from 'node:test';
import assert from 'node:assert/strict';
import { profileProgress } from '../src/member/questions.ts';
import { batchmates, inviteLink, inviteText, nextGoal, placeTaken, standing } from '../src/member/belonging.ts';
import { checkFact, describeChange, missingFacts } from '../src/member/facts.ts';

const BUET = 'Bangladesh University of Engineering & Technology';
const me = { uid: 'me-123456', id: 'me-123456', name: 'Karim', profileType: 'Alumni', university: BUET, department: 'Civil Engineering', graduationYear: '2012', createdAt: '2027-01-02', role: 'ALUMNI' };
const person = (id, more = {}) => ({ id, userId: id, name: id, status: 'APPROVED', university: BUET, department: 'Civil Engineering', graduationYear: '2012', createdAt: '2027-01-01', ...more });

test('what someone said while joining already counts, and skipped questions come last', () => {
  const start = profileProgress(me);
  assert.equal(start.laid, 3);
  assert.equal(start.open[0].id, 'job');
  const later = profileProgress(me, ['job']);
  assert.notEqual(later.open[0].id, 'job');
  assert.equal(later.open.at(-1).id, 'job');
  const done = profileProgress({ ...me, photoUrl: 'x', jobRole: 'x', company: 'x', city: 'x', bio: 'x', skills: ['x'], linkedin: 'x' });
  assert.equal(done.percent, 100);
  assert.equal(done.open.length, 0);
  assert.ok(!profileProgress({ ...me, profileType: 'Student' }).open.some((q) => q.id === 'job' || q.id === 'company'));
});

test('only people who joined take a seat', () => {
  const alumni = [person('a-111111'), person('b-222222', { userId: 'usr-collected' }), person('c-333333', { graduationYear: '2011' })];
  assert.deepEqual(batchmates(alumni, BUET, 'Civil engineering', '2012').map((a) => a.id), ['a-111111']);
  assert.equal(nextGoal(1), 3);
  assert.equal(nextGoal(3), 5);
  assert.equal(placeTaken([], me), 'First of the class of 2012');
  assert.equal(placeTaken(alumni, me), 'Number 3 from Civil Engineering, BUET');
  const rank = standing([...alumni, ...['d', 'e', 'f'].map((x) => person(`${x}-444444`, { university: 'University of Dhaka' }))], BUET);
  assert.deepEqual([rank.count, rank.place, rank.next], [2, 2, { name: 'DU', gap: 1 }]);
});

test('an invitation carries the batch, and hides nobody who is not listed', () => {
  assert.equal(inviteLink(me, 'https://x.y'), 'https://x.y/join?by=me-123456');
  assert.match(inviteLink({ ...me, profileType: 'Student' }, 'https://x.y'), /type=Student/);
  const text = inviteText(me, 2, 'https://x.y/join', 'bn');
  assert.match(text, /BUET Civil Engineering 2012/);
  assert.match(text, /২ জন/);
});

test('campus questions skip what is known and what is waiting to be checked', () => {
  const known = { batches: [], departments: [], requests: [] };
  const all = missingFacts(me, known);
  assert.equal(all[0].field, 'historicalMilestones');
  const waiting = { ...known, requests: [{ requesterId: me.uid, status: 'PENDING', targetId: all[0].targetId, newValue: '{"historicalMilestones":"x","year":"2012"}' }] };
  assert.ok(!missingFacts(me, waiting).some((f) => f.field === 'historicalMilestones'));
  const listed = { ...known, departments: [{ id: 'd1', university: BUET, name: 'Civil Engineering', established: '1950' }] };
  assert.ok(!missingFacts(me, listed, 'department').some((f) => f.field === 'established'));
  assert.ok(missingFacts(me, known, 'batch').every((f) => f.target === 'BATCH'));
});

test('answers are checked, and the administrator sees everything that was sent', () => {
  assert.equal(checkFact('established', '1974').value, '1974');
  assert.ok(checkFact('established', '3000').problem);
  assert.equal(checkFact('studentsCount', ' 60 ').value, 60);
  assert.ok(checkFact('studentsCount', '-4').problem);
  assert.ok(checkFact('website', 'javascript:alert(1)').problem);
  assert.ok(checkFact('description', 'x'.repeat(500)).problem);
  assert.equal(describeChange('{"established":"1974","role":"SUPER_ADMIN"}'), 'Started in: 1974, role: SUPER_ADMIN');
  assert.equal(describeChange('plain words'), 'plain words');
});
