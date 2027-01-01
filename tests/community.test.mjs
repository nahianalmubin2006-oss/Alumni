import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarLink, daysUntil, isOver, newId, problemWith, whenText } from '../src/community/types.ts';
import { neighbours } from '../src/community/nearby.ts';

const NOW = '2027-01-10T12:00';

test('a list in order of name is newest first', () => {
  const [old, later] = [newId(1_700_000_000_000), newId(1_700_000_060_000)];
  assert.ok(later < old);
  assert.match(later, /^[0-9]{13}-[a-z0-9]{8}$/);
});

test('an event is over the day after, a job when it is filled or its last day has passed', () => {
  assert.equal(isOver({ kind: 'events', startsAt: '2027-01-10T09:00' }, NOW), false);
  assert.equal(isOver({ kind: 'events', startsAt: '2027-01-09T23:00' }, NOW), true);
  assert.equal(isOver({ kind: 'jobs', closesOn: '2027-01-10', closed: false }, NOW), false);
  assert.equal(isOver({ kind: 'jobs', closesOn: '2027-01-09', closed: false }, NOW), true);
  assert.equal(isOver({ kind: 'jobs', closed: true }, NOW), true);
  assert.equal(daysUntil('2027-02-01T18:00', NOW), 22);
});

test('a time is shown as it was written, wherever the reader is', () => {
  assert.equal(whenText('2027-02-14T18:05'), 'Sunday 14 February, 6:05 pm');
  assert.equal(whenText('nonsense'), '');
  const link = new URL(calendarLink({ title: 'A & B', startsAt: '2027-02-14T18:00', place: 'TSC' }, 'https://x.y'));
  assert.equal(link.searchParams.get('dates'), '20270214T180000/20270214T200000');
  assert.equal(link.searchParams.get('text'), 'A & B');
});

test('what is missing is said before anything is sent', () => {
  const event = { title: 'Reunion', startsAt: '2027-02-14T18:00', place: 'TSC' };
  assert.equal(problemWith('events', event, NOW), '');
  assert.match(problemWith('events', { ...event, place: '' }, NOW), /where/);
  assert.equal(problemWith('events', { ...event, place: '', isOnline: true }, NOW), '');
  assert.match(problemWith('events', { ...event, startsAt: '2027-01-01T10:00' }, NOW), /passed/);
  assert.match(problemWith('jobs', { title: 'Engineer' }, NOW), /where/);
  assert.match(problemWith('memories', { title: 'Tea', year: '09' }, NOW), /four digits/);
  assert.match(problemWith('questions', { title: '' }, NOW), /question/);
});

test('people nearby: own university first, then the closest', () => {
  const at = { Dhaka: [23.8, 90.4], Gazipur: [24, 90.42], Sylhet: [24.9, 91.87] };
  const places = { city: (city) => at[city] || null };
  const people = [['a', 'Dhaka', 'DU'], ['b', 'Gazipur', 'BUET'], ['c', 'Sylhet', 'BUET'], ['d', 'Nowhere', 'BUET']].map(([id, city, university]) => ({ id, name: id, city, country: 'Bangladesh', university }));
  assert.deepEqual(neighbours(people, places, at.Dhaka, 40, 'BUET').map((one) => one.person.id), ['b', 'a']);
  assert.deepEqual(neighbours(people, places, at.Dhaka, 500).map((one) => one.person.id), ['a', 'b', 'c']);
});
