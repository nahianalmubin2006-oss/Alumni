import test from 'node:test';
import assert from 'node:assert/strict';
import { mentionsDepartment, rankFeed, topicOf, universityOf } from '../src/utils/newsRanking.ts';

const NOW = Date.parse('2027-01-01T00:00:00Z');
const BUET = 'Bangladesh University of Engineering & Technology';
const story = (title, daysAgo = 1, university) => ({
  id: title, title, source: 'Paper', url: `https://example.com/${encodeURIComponent(title)}`, university,
  publishedAt: new Date(NOW - daysAgo * 86400000).toISOString(),
});
const order = (items, reader) => rankFeed(items, reader, NOW).map(({ item }) => item.title);

test('a university is recognised by name, word order and capital letters only', () => {
  assert.equal(universityOf({ title: 'Dhaka University opens a hall' }), 'University of Dhaka');
  assert.equal(universityOf({ title: 'Dhaka University of Engineering & Technology opens a hall' }), 'Dhaka University of Engineering & Technology');
  assert.equal(universityOf({ title: 'BUET team builds a robot' }), BUET);
  assert.equal(universityOf({ title: 'Students have just one demand' }), undefined);
});

test('departments match on their own words, not on words every campus story has', () => {
  const cse = 'Computer Science and Engineering';
  assert.ok(mentionsDepartment('CSE students win a contest', cse));
  assert.ok(mentionsDepartment('New computer lab opens', cse));
  assert.ok(!mentionsDepartment('Science fair at the engineering faculty', cse));
  assert.ok(!mentionsDepartment('A public university gets a new gate', 'Public Administration'));
  assert.ok(!mentionsDepartment('Anything', undefined));
});

test('sad news is never filed as an achievement', () => {
  assert.equal(topicOf(story('Student wins gold medal')), 'Achievements');
  assert.equal(topicOf(story('Award-winning student dies in road accident')), 'Campus');
});

test('the reader’s department and university come first, with the reason shown', () => {
  const items = [story('Others open a gate', 0, 'University of Rajshahi'), story('BUET opens a gate', 9, BUET), story('BUET computer lab opens', 9, BUET)];
  const ranked = rankFeed(items, { university: BUET, department: 'Computer Science and Engineering' }, NOW);
  assert.deepEqual(ranked.map((r) => r.reason), ['Your department', 'Your university', undefined]);
});

test('a visitor we know nothing about gets fresh news without invented reasons', () => {
  const ranked = rankFeed([story('Old gate', 40), story('New gate', 0)], {}, NOW);
  assert.deepEqual(ranked.map((r) => [r.item.title, r.reason]), [['New gate', undefined], ['Old gate', undefined]]);
});

test('every fourth story comes from outside the reader’s own campus', () => {
  const items = [...Array(9)].map((_, i) => story(`BUET gate ${i}`, 1, BUET)).concat([...Array(3)].map((_, i) => story(`Other gate ${i}`, 20, 'University of Rajshahi')));
  const ranked = order(items, { university: BUET });
  assert.ok(ranked[3].startsWith('Other') && ranked[7].startsWith('Other'));
  assert.equal(new Set(ranked).size, items.length);
});

test('hidden topics and opened stories sink', () => {
  const items = [story('Team wins a medal'), story('Research on rice')];
  assert.equal(order(items, {})[0], 'Team wins a medal');
  assert.equal(order(items, { lessOf: { Achievements: 1 } })[0], 'Research on rice');
  assert.equal(order(items, { opened: ['Team wins a medal'] })[0], 'Research on rice');
});
