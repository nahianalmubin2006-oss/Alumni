import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_DIRECTORY_UNIVERSITIES } from '../src/data/initialData.ts';
import { getUniversityInfo } from '../src/data/universityInfo.ts';
import { searchNames } from '../src/utils/nameSearch.ts';

const names = ALL_DIRECTORY_UNIVERSITIES.map((u) => u.name);
const first = (query) => searchNames(names, query, (name) => getUniversityInfo(name)?.short || '')[0];

test('universities are found by short name, unfinished words, word order and old spellings', () => {
  const BUP = 'Bangladesh University of Professionals';
  for (const query of ['BUP', 'bup', 'professional', 'bangladesh university of professional', 'University Professionals']) assert.equal(first(query), BUP, query);
  assert.equal(first('dhaka university'), 'University of Dhaka');
  assert.equal(first('chattogram university'), 'University of Chittagong');
  assert.equal(first('buet'), 'Bangladesh University of Engineering & Technology');
  assert.equal(first('bangladesh university of engineering and technology'), 'Bangladesh University of Engineering & Technology');
  assert.equal(first('zzzz'), undefined);
});

test('departments are found by their letters, and an empty search keeps the whole list', () => {
  const departments = ['Law', 'Civil Engineering', 'Computer Science & Engineering', 'Electrical and Electronic Engineering'];
  assert.deepEqual(searchNames(departments, 'cse'), ['Computer Science & Engineering']);
  assert.deepEqual(searchNames(departments, 'EEE'), ['Electrical and Electronic Engineering']);
  assert.deepEqual(searchNames(departments, ''), departments);
});
