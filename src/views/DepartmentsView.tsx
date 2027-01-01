import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../context/DataContext';
import { VERIFIED_DEPARTMENT_SEEDS } from '../data/verifiedDepartments';
import type { Department } from '../types';
import { ArrowRight, ChevronDown, Search } from 'lucide-react';
import { AutoMore } from '../components/AutoMore';
import { CountHero, Marquee } from '../components/CountHero';
import { SubjectArt, hasArt, toneOf } from '../components/SubjectArt';
import { UniversityLogo } from '../components/UniversityLogo';
import { getUniversityInfo, matchesUniversitySearch } from '../data/universityInfo';
import { useSpotlight, useTypedExamples } from '../motion/motion';
import { searchNames } from '../utils/nameSearch';
import { isReturning } from '../utils/returning';

interface DepartmentsViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
}

const PAGE_SIZE = 30;
const GROUP_TONE: Record<string, 'blue' | 'gold' | 'navy' | 'sky'> = {
  Engineering: 'blue', Science: 'navy', Business: 'gold', Arts: 'sky', Law: 'sky', Health: 'gold', Agriculture: 'navy',
};
const countOf = (total: number) => `${total} ${total === 1 ? 'university' : 'universities'}`;

/** How the list looked when a subject was opened, so Back returns to the same place. */
let left: { search: string; group: string; visible: number; opened: string; scroll: number } | null = null;

export const DepartmentsView: React.FC<DepartmentsViewProps> = ({ onNavigate }) => {
  const { departments, alumni, students } = useData();
  const [before] = useState(() => (isReturning() ? left : null));
  const [search, setSearch] = useState(before?.search || '');
  const [group, setGroup] = useState(before?.group || 'All');
  const [visible, setVisible] = useState(before?.visible || PAGE_SIZE);
  const [opened, setOpened] = useState(before?.opened || '');
  const searchBox = useTypedExamples(['CSE', 'Pharmacy', 'Law', 'Economics']);
  const tiles = useRef<HTMLUListElement>(null);
  const keys = useRef<HTMLUListElement>(null);
  useSpotlight(tiles, 1900);
  useSpotlight(keys, 1500);
  useLayoutEffect(() => {
    if (before) window.scrollTo({ top: before.scroll, behavior: 'instant' });
  }, [before]);

  const normalizeDepartmentName = (value: string) => value.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

  // Master directory: always show the complete department taxonomy.
  // Verified university offerings are merged from the source-backed catalog and live Firestore.
  const directoryDepartments = useMemo(() => {
    const merged = new Map<string, {
      name: string;
      group: Department['group'];
      universities: Set<string>;
      verified: boolean;
    }>();

    VERIFIED_DEPARTMENT_SEEDS.forEach((d) => {
      const key = normalizeDepartmentName(d.name);
      const existing = merged.get(key);
      if (existing) {
        existing.universities.add(d.university);
        existing.verified = true;
      } else {
        merged.set(key, {
          name: d.name,
          group: d.group,
          universities: new Set([d.university]),
          verified: true,
        });
      }
    });

    departments.forEach((d) => {
      if (d.status === 'Inactive') return;
      const key = normalizeDepartmentName(d.name);
      const existing = merged.get(key);
      if (existing) {
        if (d.university) existing.universities.add(d.university);
        existing.verified = true;
      } else {
        merged.set(key, {
          name: d.name,
          group: (d.group || 'Engineering') as any,
          universities: new Set(d.university ? [d.university] : []),
          verified: true,
        });
      }
    });

    alumni.forEach((a) => {
      if (!a.department || !a.university) return;
      const key = normalizeDepartmentName(a.department);
      const existing = merged.get(key);
      if (existing) {
        existing.universities.add(a.university);
      }
    });

    students.forEach((s) => {
      if (!s.department || !s.university) return;
      const key = normalizeDepartmentName(s.department);
      const existing = merged.get(key);
      if (existing) {
        existing.universities.add(s.university);
      }
    });

    return Array.from(merged.values());
  }, [departments, alumni, students]);

  const filtered = useMemo(() => {
    const inGroup = directoryDepartments
      .filter((d) => group === 'All' || d.group === group)
      .sort((a, b) => b.universities.size - a.universities.size || a.name.localeCompare(b.name));
    const query = search.trim().toLowerCase();
    if (!query) return inGroup;
    // Subjects by name or short form first (CSE), then those taught at a university that matches.
    const byName = new Map(inGroup.map((d) => [d.name, d]));
    const named = searchNames([...byName.keys()], query).map((name) => byName.get(name)!);
    return [...named, ...inGroup.filter((d) => !named.includes(d) && [...d.universities].some((u) => matchesUniversitySearch(u, query)))];
  }, [directoryDepartments, search, group]);

  const parade = useMemo(
    () => [...directoryDepartments].sort((a, b) => b.universities.size - a.universities.size).slice(0, 32),
    [directoryDepartments]
  );
  const searching = Boolean(search.trim()) || group !== 'All';
  // The best-known subjects get a picture. Everything else, and every search result, is a button below.
  const pictured = searching ? [] : filtered.filter((d) => hasArt(d.name)).slice(0, 12);
  const rest = filtered.filter((d) => !pictured.includes(d));
  const openSubject = (d: { name: string; group: string }) => {
    left = { search, group, visible, opened, scroll: window.scrollY };
    onNavigate('departmentUniversities', { dept: d.name, group: d.group });
  };
  const restart = () => { setVisible(PAGE_SIZE); setOpened(''); };

  return (
    <>
    <CountHero
      title="Departments"
      total={directoryDepartments.length}
      unit="departments to explore"
      text="Choose a subject to see which universities teach it and who studied it."
      facts={[['subject areas', new Set(directoryDepartments.map((d) => d.group)).size], ['places to study them', directoryDepartments.reduce((sum, d) => sum + d.universities.size, 0)]]}
    >
      {[0, 1].map((row) => (
        <Marquee key={row} reverse={row === 1} seconds={90 + row * 20}>
          {parade.filter((_, index) => index % 2 === row).map((d) => (
            <span key={d.name} className={`marquee-subject subject-${GROUP_TONE[d.group] || 'blue'}`}>{d.name}</span>
          ))}
        </Marquee>
      ))}
    </CountHero>
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-10">
      <div className="grid md:grid-cols-[1fr_16rem] gap-3">
        <label className="relative block">
          <span className="sr-only">Search departments</span>
          <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            ref={searchBox}
            value={search}
            onChange={(e) => { setSearch(e.target.value); restart(); }}
            className="account-input account-input-icon"
            placeholder="e.g. Pharmacy, CSE, Law"
          />
        </label>
        <select
          value={group}
          onChange={(e) => { setGroup(e.target.value); restart(); }}
          aria-label="Subject area"
          className="account-input cursor-pointer"
        >
          <option value="All">All subject areas</option>
          <option value="Engineering">Engineering & Technology</option>
          <option value="Science">Science & Life Science</option>
          <option value="Business">Business & Economics</option>
          <option value="Arts">Arts & Social Science</option>
          <option value="Law">Law</option>
          <option value="Health">Health & Medical</option>
          <option value="Agriculture">Agriculture & Veterinary</option>
        </select>
      </div>

      {pictured.length > 0 && (
        <ul ref={tiles} data-lively className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 sm:gap-4">
          {pictured.map((d) => (
            <li key={d.name} data-arrive>
              <button type="button" onClick={() => openSubject(d)} className={`subject-tile subject-${toneOf(d.name)} push`}>
                <SubjectArt name={d.name} />
                <span className="display text-lg font-bold leading-tight">{d.name}</span>
                <span className="text-sm opacity-85 mt-1">{countOf(d.universities.size)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {searching ? (
        <p className="mt-6 text-sm text-slate-500" aria-live="polite">{rest.length} {rest.length === 1 ? 'department' : 'departments'}</p>
      ) : (
        <h2 className="section-title mt-12">More departments</h2>
      )}

      <ul ref={keys} data-lively className="mt-5 grid md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
        {rest.slice(0, visible).map((d) => {
          const isOpen = opened === d.name;
          const names = isOpen ? [...d.universities].sort((a, b) => Number(Boolean(getUniversityInfo(b)?.logo)) - Number(Boolean(getUniversityInfo(a)?.logo))).slice(0, 5) : [];
          return (
            <li key={`${group}-${d.name}`} data-arrive className={`subject-key subject-${GROUP_TONE[d.group] || 'blue'} ${isOpen ? 'is-open' : ''}`}>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpened(isOpen ? '' : d.name)} className="subject-key-top">
                <span className="subject-count display" aria-hidden="true">{d.universities.size}</span>
                <span className="min-w-0 flex-1">
                  <span className="block display text-lg font-bold leading-tight">{d.name}</span>
                  <span className="sr-only">{countOf(d.universities.size)}</span>
                </span>
                <ChevronDown className="w-5 h-5 shrink-0 subject-arrow" aria-hidden="true" />
              </button>
              {isOpen && (
                <div className="px-4 pb-4">
                  {names.length > 0 && (
                    <ul className="flex flex-wrap gap-2">
                      {names.map((name, index) => (
                        <li key={name} className="subject-logo" style={{ animationDelay: `${80 + index * 65}ms` }}>
                          <button
                            type="button"
                            aria-label={`${d.name} at ${name}`}
                            title={name}
                            onClick={() => {
                              left = { search, group, visible, opened, scroll: window.scrollY };
                              onNavigate('departmentProfile', { dept: d.name, uni: name });
                            }}
                            className="block cursor-pointer"
                          >
                            <UniversityLogo name={name} size="sm" className="w-12 h-12 rounded-2xl" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <button type="button" onClick={() => openSubject(d)} className="btn subject-go push mt-4">
                    {d.universities.size === 1 ? 'See the university' : `See all ${countOf(d.universities.size)}`} <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {filtered.length === 0 && (
        <p className="mt-6 text-base text-slate-600">
          No department matches “{search}”.
          <button type="button" onClick={() => { setSearch(''); setGroup('All'); restart(); }} className="ml-2 link-more">Clear search</button>
        </p>
      )}
      <AutoMore shown={Math.min(visible, rest.length)} total={rest.length} onMore={() => setVisible((v) => v + PAGE_SIZE)} />
    </div>
    </>
  );
};
