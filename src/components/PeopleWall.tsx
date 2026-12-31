import React, { useMemo } from 'react';
import { useData } from '../context/DataContext';
import { AlumniRecord } from '../types';

interface PeopleWallProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
}

const isRealEmployer = (company?: string) =>
  Boolean(company?.trim()) && !/^(unrecorded|unknown)$|\b(sector|industry|industries|consulting)$/i.test((company || '').split(/[,(]/)[0].trim());

/** Picks people from as many employers and countries as possible so the wall is varied. */
function pickPeople(alumni: AlumniRecord[], count: number): AlumniRecord[] {
  const companies = new Set<string>();
  const perCountry = new Map<string, number>();
  const picked: AlumniRecord[] = [];
  for (const person of alumni) {
    const company = (person.company || '').trim().toLowerCase();
    const inCountry = perCountry.get(person.country || '') || 0;
    if (person.status !== 'APPROVED' || !person.jobRole || !isRealEmployer(person.company)) continue;
    if (companies.has(company) || inCountry >= (person.country === 'Bangladesh' ? 2 : 3) || /university|department|^enterprise|solutions$/i.test(company)) continue;
    companies.add(company);
    perCountry.set(person.country || '', inCountry + 1);
    picked.push(person);
    if (picked.length === count) break;
  }
  return picked;
}

/** Real members of the directory: who they are, where they work, which class they were in. */
export const PeopleWall: React.FC<PeopleWallProps> = ({ onNavigate }) => {
  const { alumni } = useData();
  const people = useMemo(() => pickPeople(alumni, 7), [alumni]);
  if (people.length < 4) return null;

  return (
    <section aria-label="Graduates in the directory" className="lg:pl-6">
      <ul className="divide-y divide-slate-200 border-y border-slate-200">
        {people.map((person) => (
          <li key={person.id}>
            <button
              type="button"
              onClick={() => onNavigate('alumniProfile', { id: person.id, name: person.name })}
              className="group w-full py-4 grid grid-cols-[1fr_auto] items-baseline gap-x-4 text-left cursor-pointer"
            >
              <span className="display text-xl sm:text-2xl font-bold navy truncate group-hover:text-blue-700 transition-colors">
                {person.company?.split(/[,/(]/)[0].trim()}
              </span>
              <span className="text-sm text-slate-500 text-right">{person.country}</span>
              <span className="col-span-2 text-sm text-slate-600 truncate mt-0.5">
                {person.name}, {person.jobRole?.split('/')[0].trim()}
                {person.graduationYear ? ` · Class of ${person.graduationYear}` : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => onNavigate('alumni')} className="link-more mt-4">
        See all {alumni.filter((a) => a.status === 'APPROVED').length} graduates
      </button>
    </section>
  );
};
