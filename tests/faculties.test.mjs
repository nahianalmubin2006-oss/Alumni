import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { degreeOf, facultiesOf, hasFaculties, unitOf } from '../src/data/faculties.ts';
import { LISTED_DEPARTMENT_SEEDS } from '../src/data/verifiedDepartments.ts';
import { searchNames } from '../src/utils/nameSearch.ts';

const BAU = 'Bangladesh Agricultural University';
const read = (name) => JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), 'utf8'));

test('agricultural universities list faculties, and no departments beside them', () => {
  const info = read('universityInfo');
  const departments = read('universityDepartments');
  for (const name of Object.keys(read('universityFaculties'))) {
    assert.ok(info[name], name);
    assert.equal(departments[name], undefined, name);
  }
  assert.equal(facultiesOf(BAU).length, 6);
  assert.deepEqual(LISTED_DEPARTMENT_SEEDS.filter((d) => d.university === BAU).map((d) => d.name), facultiesOf(BAU));
  assert.equal(unitOf(BAU), 'faculty');
  assert.equal(unitOf('University of Dhaka'), 'department');
  assert.equal(hasFaculties(''), false);
});

test('a faculty is found by the degree it gives', () => {
  const find = (query) => searchNames(facultiesOf(BAU), query, (name) => degreeOf(BAU, name));
  assert.equal(find('DVM')[0], 'Veterinary Science');
  assert.equal(find('food engineering')[0], 'Agricultural Engineering and Technology');
  assert.equal(find('agriculture')[0], 'Agriculture');
});
