import type { Department } from '../types';
import listed from './universityFaculties.json';

/**
 * At the agricultural universities, and at Patuakhali, which grew out of one, people study in a faculty, and the faculty gives the degree: DVM from
 * Veterinary Science, for example. Departments there only teach single courses, so nobody would look for
 * themselves under one. These universities therefore list faculties where others list departments.
 */
const plainKey = (value?: string) => (value || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
type Row = [name: string, group: Department['group'], degree?: string];
const BY_UNIVERSITY = new Map(Object.entries(listed as unknown as Record<string, { source: string; faculties: Row[] }>).map(([name, entry]) => [plainKey(name), { name, ...entry }]));

export const hasFaculties = (university?: string) => BY_UNIVERSITY.has(plainKey(university));
export const facultiesOf = (university?: string): string[] => BY_UNIVERSITY.get(plainKey(university))?.faculties.map(([name]) => name) || [];
/** The degree a faculty gives. Empty when it is not known, or for a department elsewhere. */
export const degreeOf = (university: string | undefined, faculty: string): string => BY_UNIVERSITY.get(plainKey(university))?.faculties.find(([name]) => plainKey(name) === plainKey(faculty))?.[2] || '';
/** What the part of a university that someone studies in is called there. */
export const unitOf = (university?: string): 'faculty' | 'department' => (hasFaculties(university) ? 'faculty' : 'department');
export const unitsOf = (university?: string): 'faculties' | 'departments' => (hasFaculties(university) ? 'faculties' : 'departments');
export const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

export const FACULTY_SEEDS = [...BY_UNIVERSITY.values()].flatMap(({ name: university, source: sourceUrl, faculties }) => faculties.map(([name, group]) => ({ name, university, group, sourceUrl })));
