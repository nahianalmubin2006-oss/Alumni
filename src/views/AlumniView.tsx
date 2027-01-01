import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BadgeCheck, Handshake, LayoutGrid, List, Search, SlidersHorizontal, X } from 'lucide-react';
import { AutoMore } from '../components/AutoMore';
import { Odometer } from '../components/CountHero';
import { Face } from '../components/Face';
import { SearchSelect } from '../components/SearchSelect';
import { YearWall } from '../components/YearWall';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { ALL_DIRECTORY_UNIVERSITIES, RAW_DEPARTMENT_CATALOG, isDepartmentMatch } from '../data/initialData';
import { getUniversityInfo } from '../data/universityInfo';
import { CountUp } from '../motion/CountUp';
import { Globe } from '../motion/Globe';
import { useTypedExamples } from '../motion/motion';
import { AlumniRecord } from '../types';
import { loadPlaces, type Places } from '../utils/geo';
import { isMentor } from '../utils/hasJoined';
import { uniquePeople } from '../utils/uniquePeople';

interface AlumniViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
}

const PAGE_SIZE = 18;
const DHAKA: [number, number] = [23.81, 90.41];

const NO_FILTERS = {
  university: '', type: '', department: '', group: '', country: '', sector: '',
  from: '', to: '', verified: false, mentor: false,
};
type Filters = typeof NO_FILTERS;

const GROUPS: Array<[value: string, label: string]> = [
  ['Engineering', 'Engineering and technology'], ['Business', 'Business'], ['Science', 'Science'], ['Health', 'Medicine and health'],
  ['Arts', 'Arts and social sciences'], ['Law', 'Law'], ['Agriculture', 'Agriculture'],
];

const SORTS = {
  'name-asc': 'Name, A to Z', 'name-desc': 'Name, Z to A', 'year-newest': 'Newest graduates first', 'year-oldest': 'Oldest graduates first',
  'university-asc': 'University', 'dept-asc': 'Department',
};
type Sort = keyof typeof SORTS;

const same = (a?: string, b?: string) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();

const yearOf = (person: AlumniRecord): number | null => {
  const found = /\b(19|20)\d\d\b/.exec(`${person.graduationYear || ''} ${person.batch || ''}`);
  return found ? Number(found[0]) : null;
};

const TYPE_OF = new Map(ALL_DIRECTORY_UNIVERSITIES.map((u) => [u.name.toLowerCase(), String(u.type)]));
const GROUP_OF = new Map(RAW_DEPARTMENT_CATALOG.flatMap((d) => [d.name, ...d.aliases].map((name) => [name.toLowerCase(), String(d.group)] as [string, string])));

const tally = (values: Array<string | undefined>) => {
  const counts = new Map<string, number>();
  values.forEach((value) => value && counts.set(value, (counts.get(value) || 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

const Pick: React.FC<{ label: string; value: string; empty: string; options: Array<[value: string, label: string]>; onChange: (value: string) => void }> = ({ label, value, empty, options, onChange }) => (
  <label className="block">
    <span className="field-label">{label}</span>
    <select value={value} onChange={(event) => onChange(event.target.value)} className="account-input">
      <option value="">{empty}</option>
      {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
  </label>
);

export const AlumniView: React.FC<AlumniViewProps> = ({ onNavigate }) => {
  const { currentUser, userProfile, isSuperAdmin, isUniversityAdmin } = useAuth();
  const { universities, alumni, allUsers, loadingData } = useData();
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('name-asc');
  const [pages, setPages] = useState(1);
  const [open, setOpen] = useState(false);
  const [asList, setAsList] = useState(false);
  const [places, setPlaces] = useState<Places | null>(null);
  const results = useRef<HTMLDivElement>(null);
  const searchBox = useTypedExamples(['Software Engineer', 'Rahman', 'Professor', 'Canada', '2007']);

  useEffect(() => {
    let left = false;
    loadPlaces().then((loaded) => !left && setPlaces(loaded)).catch(() => undefined);
    return () => { left = true; };
  }, []);

  // Typing does not search again for every letter.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(typed.trim().toLowerCase()), 250);
    return () => clearTimeout(timer);
  }, [typed]);

  const set = (change: Partial<Filters>) => {
    setFilters((now) => ({ ...now, ...change }));
    setPages(1);
  };
  /** From the globe and the lists below: choose, then show what was chosen. */
  const jumpTo = (change: Partial<Filters>) => {
    set(change);
    results.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const clear = () => {
    setTyped('');
    setQuery('');
    set(NO_FILTERS);
  };

  const people = useMemo(() => {
    const students = new Set(allUsers.filter((user) => user.profileType === 'Student').flatMap((user) => [user.uid, user.id]));
    return uniquePeople(alumni).filter((person) => {
      // Old student records may still sit in this collection. They are never listed as graduates.
      if ((person as { profileType?: string }).profileType === 'Student' || students.has(person.userId || person.id)) return false;
      if (person.status && person.status.toUpperCase() !== 'APPROVED') return false;
      // Someone who hid their profile is seen only by themselves and by administrators.
      const isOwner = Boolean(currentUser && (currentUser.uid === person.userId || currentUser.uid === person.id));
      return person.publicDirectoryVisible !== false || isOwner || isSuperAdmin || isUniversityAdmin;
    });
  }, [alumni, allUsers, currentUser, isSuperAdmin, isUniversityAdmin]);

  const typeOf = useMemo(() => {
    const own = new Map(universities.filter((u) => u.name && u.type).map((u) => [u.name.toLowerCase(), String(u.type)]));
    return (name?: string) => own.get((name || '').toLowerCase()) || TYPE_OF.get((name || '').toLowerCase());
  }, [universities]);

  const matches = useMemo(() => {
    const f = filters;
    const [from, to] = [Number(f.from) || 0, Number(f.to) || 9999];
    return (person: AlumniRecord, ignoreYear = false) => {
      if (f.verified && !person.isVerified) return false;
      if (f.mentor && !isMentor(person)) return false;
      if (f.university && !same(person.university, f.university)) return false;
      if (f.type && typeOf(person.university) !== f.type) return false;
      if (f.department && !same(person.department, f.department) && !isDepartmentMatch(person.department || '', f.department)) return false;
      if (f.group && GROUP_OF.get((person.department || '').toLowerCase()) !== f.group) return false;
      if (f.country && person.country !== f.country) return false;
      if (f.sector && person.sector !== f.sector) return false;
      if (!ignoreYear && (f.from || f.to)) {
        const year = yearOf(person);
        if (year === null || year < from || year > to) return false;
      }
      if (!query) return true;
      const words = [
        person.name, person.university, getUniversityInfo(person.university)?.short, person.department, person.jobRole, person.company, person.country, person.city,
        person.batch, person.batchNumber && `batch ${person.batchNumber}`, person.academicSession, person.studentId, person.degreeTitle, person.bio,
        person.graduationYear, person.sector, person.specialization, person.degree, person.notes,
      ].filter(Boolean).join(' ').toLowerCase();
      return words.includes(query);
    };
  }, [filters, query, typeOf]);

  const found = useMemo(() => {
    const by = (a?: string, b?: string) => (a || '').toLowerCase().localeCompare((b || '').toLowerCase());
    return people.filter((person) => matches(person)).sort((a, b) => {
      const name = by(a.name, b.name);
      switch (sort) {
        case 'name-desc': return -name;
        case 'university-asc': return by(a.university, b.university) || name;
        case 'dept-asc': return by(a.department, b.department) || name;
        case 'year-newest': return (yearOf(b) || 0) - (yearOf(a) || 0) || name;
        case 'year-oldest': return (yearOf(a) || 9999) - (yearOf(b) || 9999) || name;
        default: return name;
      }
    });
  }, [people, matches, sort]);

  // The bars follow every other choice, so they never promise people who are not in the list.
  const yearCounts = useMemo(() => {
    const counts = new Map<number, number>();
    people.forEach((person) => {
      const year = yearOf(person);
      if (year && year >= 1950) counts.set(year, (counts.get(year) || 0) + (matches(person, true) ? 1 : 0));
    });
    return counts;
  }, [people, matches]);

  const countries = useMemo(() => tally(people.map((person) => person.country)), [people]);
  const sectors = useMemo(() => tally(people.map((person) => person.sector)), [people]);
  const universityCounts = useMemo(() => tally(people.map((person) => person.university)), [people]);
  const departmentCounts = useMemo(() => tally(people.filter((person) => !filters.university || same(person.university, filters.university)).map((person) => person.department)), [people, filters.university]);

  const points = useMemo(
    () => countries.flatMap(([name, count]) => {
      const at = name === 'Bangladesh' ? DHAKA : places?.country(name);
      return at ? [{ key: name, at, label: name, count }] : [];
    }),
    [countries, places]
  );

  const shown = found.slice(0, pages * PAGE_SIZE);
  const oneYear = filters.from && filters.from === filters.to ? Number(filters.from) : null;
  const chosen: Array<[label: string, remove: Partial<Filters>]> = [
    ...(filters.country ? [[filters.country, { country: '' }] as [string, Partial<Filters>]] : []),
    ...(filters.university ? [[getUniversityInfo(filters.university)?.short || filters.university, { university: '' }] as [string, Partial<Filters>]] : []),
    ...(filters.department ? [[filters.department, { department: '' }] as [string, Partial<Filters>]] : []),
    ...(filters.from || filters.to ? [[oneYear ? `Class of ${oneYear}` : `${filters.from || 'Any year'} to ${filters.to || 'now'}`, { from: '', to: '' }] as [string, Partial<Filters>]] : []),
    ...(filters.type ? [[`${filters.type} universities`, { type: '' }] as [string, Partial<Filters>]] : []),
    ...(filters.group ? [[GROUPS.find(([key]) => key === filters.group)?.[1] || filters.group, { group: '' }] as [string, Partial<Filters>]] : []),
    ...(filters.sector ? [[filters.sector, { sector: '' }] as [string, Partial<Filters>]] : []),
    ...(filters.verified ? [['Checked by an administrator', { verified: false }] as [string, Partial<Filters>]] : []),
    ...(filters.mentor ? [['Mentors', { mentor: false }] as [string, Partial<Filters>]] : []),
  ];

  return (
    <>
      <section className="world-hero">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 world-hero-grid">
          <div className="world-hero-words">
            <h1 className="display text-xl sm:text-2xl font-bold">Graduates</h1>
            <p className="mt-1">
              <span className="count-hero-number display block"><Odometer key={people.length} value={people.length} /></span>
              <span className="display block text-2xl sm:text-4xl font-bold leading-tight">in <CountUp value={countries.length} /> countries</span>
            </p>
            <p className="mt-3 text-base sm:text-lg text-white/85 max-w-md">They all left from the same few campus gates. Turn the globe and see where they went.</p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button type="button" onClick={() => onNavigate('account', currentUser ? { tab: 'overview' } : { mode: 'signup', type: 'Alumni' })} className="btn btn-join">
                {currentUser ? 'Open my profile' : 'Put me on the globe'}
              </button>
              <button type="button" onClick={() => onNavigate('notableAlumni')} className="btn btn-glass"><span className="sm:hidden">Famous names</span><span className="max-sm:hidden">Well-known graduates</span></button>
            </div>
          </div>
          <Globe points={points} home={DHAKA} active={filters.country || undefined} onPick={(name) => jumpTo({ country: filters.country === name ? '' : name })} className="world-globe" />
        </div>
        <ul className="world-chips" aria-label="Countries">
          {countries.map(([name, count]) => (
            <li key={name}>
              <button type="button" aria-pressed={filters.country === name} onClick={() => set({ country: filters.country === name ? '' : name })}>{name} <b>{count}</b></button>
            </li>
          ))}
        </ul>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-10">
        <div className="relative max-w-3xl mx-auto -mt-8 z-10">
          <Search aria-hidden="true" className="w-5 h-5 text-slate-500 absolute left-5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input ref={searchBox} value={typed} onChange={(event) => { setTyped(event.target.value); setPages(1); }} placeholder="Name, job, company or city" aria-label="Search graduates" className="account-input big-search" />
          {typed && <button type="button" onClick={() => setTyped('')} aria-label="Clear the search" className="absolute right-3 top-1/2 -translate-y-1/2 w-11 h-11 grid place-items-center rounded-full text-slate-500 cursor-pointer"><X className="w-5 h-5" /></button>}
        </div>

        <div ref={results} className="scroll-mt-20 pt-7 sm:pt-10">
          <YearWall counts={yearCounts} value={oneYear} onChange={(year) => set({ from: year ? String(year) : '', to: year ? String(year) : '' })} />
        </div>

        <div className="mt-7 flex flex-wrap items-center gap-2.5">
          <p className="mr-auto text-lg text-slate-600" aria-live="polite"><b className="display text-2xl navy"><CountUp value={found.length} /></b> {found.length === 1 ? 'graduate' : 'graduates'}</p>
          <button type="button" aria-expanded={open} onClick={() => setOpen((now) => !now)} className="btn btn-secondary"><SlidersHorizontal className="w-4 h-4" /> {open ? 'Close filters' : 'Filters'}</button>
          <div className="segmented max-sm:hidden" role="group" aria-label="How to show people">
            <button type="button" aria-pressed={!asList} onClick={() => setAsList(false)} aria-label="Cards" title="Cards"><LayoutGrid className="w-5 h-5" /></button>
            <button type="button" aria-pressed={asList} onClick={() => setAsList(true)} aria-label="List" title="List"><List className="w-5 h-5" /></button>
          </div>
        </div>

        {open && (
          <div className="card p-5 sm:p-7 mt-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div><span className="field-label">University</span><SearchSelect kind="university" label="University" value={filters.university} options={universityCounts.map(([name]) => name)} emptyOption="All universities" placeholder="All universities" onChange={(university) => set({ university })} /></div>
              <div><span className="field-label">Department</span><SearchSelect kind="department" label="Department" value={filters.department} options={departmentCounts.map(([name]) => name)} emptyOption="All departments" placeholder="All departments" onChange={(department) => set({ department })} /></div>
              <Pick label="Country" value={filters.country} empty="All countries" options={countries.map(([name, count]) => [name, `${name} (${count})`])} onChange={(country) => set({ country })} />
              <Pick label="Subject area" value={filters.group} empty="All subjects" options={GROUPS} onChange={(group) => set({ group })} />
              <Pick label="Field of work" value={filters.sector} empty="All fields" options={sectors.map(([name, count]) => [name, `${name} (${count})`])} onChange={(sector) => set({ sector })} />
              <Pick label="Kind of university" value={filters.type} empty="Public and private" options={[['Public', 'Public'], ['Private', 'Private'], ['International', 'International']]} onChange={(type) => set({ type })} />
              <label className="block"><span className="field-label">Graduated from</span><input inputMode="numeric" maxLength={4} value={filters.from} onChange={(event) => set({ from: event.target.value.replace(/\D/g, '') })} placeholder="e.g. 2010" className="account-input" /></label>
              <label className="block"><span className="field-label">Until</span><input inputMode="numeric" maxLength={4} value={filters.to} onChange={(event) => set({ to: event.target.value.replace(/\D/g, '') })} placeholder="e.g. 2015" className="account-input" /></label>
              <label className="block"><span className="field-label">Order</span><select value={sort} onChange={(event) => setSort(event.target.value as Sort)} className="account-input">{Object.entries(SORTS).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>
            </div>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button type="button" aria-pressed={filters.mentor} onClick={() => set({ mentor: !filters.mentor })} className="editor-chip"><Handshake className="w-4 h-4" /> Open to mentoring</button>
              <button type="button" aria-pressed={filters.verified} onClick={() => set({ verified: !filters.verified })} className="editor-chip"><BadgeCheck className="w-4 h-4" /> Checked by an administrator</button>
            </div>
          </div>
        )}

        {chosen.length > 0 && (
          <ul className="mt-4 flex flex-wrap items-center gap-2" aria-label="Chosen filters">
            {chosen.map(([label, remove]) => <li key={label}><button type="button" onClick={() => set(remove)} aria-label={`Remove ${label}`} className="chosen-chip">{label} <X className="w-4 h-4" /></button></li>)}
            {chosen.length > 1 && <li><button type="button" onClick={clear} className="link-more px-2">Clear all</button></li>}
          </ul>
        )}

        {loadingData && people.length === 0 ? (
          <div className="mt-5 grid md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">{Array.from({ length: 9 }, (_, i) => <div key={i} className="h-40 rounded-3xl bg-slate-100 animate-pulse" />)}</div>
        ) : found.length === 0 ? (
          <div className="card mt-5 p-8 sm:p-12 text-center">
            <h2 className="display text-2xl font-bold navy">Nobody here yet</h2>
            <p className="mt-2 text-lg text-slate-600">Someone has to be the first. It could be you, or a friend you know.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {!currentUser && <button type="button" onClick={() => onNavigate('account', { mode: 'signup', type: 'Alumni', ...(filters.university ? { uni: filters.university } : {}), ...(filters.department ? { dept: filters.department } : {}), ...(oneYear ? { year: String(oneYear) } : {}) })} className="btn btn-join">Be the first</button>}
              <button type="button" onClick={clear} className="btn btn-secondary">Show everyone</button>
            </div>
          </div>
        ) : (
          <ul className={`mt-5 grid gap-3 ${asList ? 'people-list' : 'md:grid-cols-2 lg:grid-cols-3 sm:gap-4'}`}>
            {shown.map((person) => {
              const year = yearOf(person);
              const isClassmate = Boolean(userProfile?.department && person.userId !== userProfile.uid && same(person.university, userProfile.university) && isDepartmentMatch(person.department || '', userProfile.department));
              return (
                <li key={person.id} className="card grad-card">
                  <button type="button" onClick={() => onNavigate('alumniProfile', { id: person.id, name: person.name })}>
                    <span className="grad-top">
                      <Face name={person.name} photo={person.photoUrl} className="grad-face" />
                      {year && <span className="grad-year display" aria-hidden="true">{year}</span>}
                    </span>
                    <span className="grad-words">
                      <span className="block text-lg font-bold navy leading-snug">{person.name}{person.isVerified && <BadgeCheck role="img" aria-label="Checked" className="inline-block w-5 h-5 ml-1 -mt-0.5 text-blue-600" />}</span>
                      <span className="block text-base text-slate-700 leading-snug mt-0.5 line-clamp-2">{[person.jobRole, person.company].filter(Boolean).join(', ')}</span>
                      <span className="block text-[0.9375rem] text-slate-500 leading-snug mt-2">{[person.department, getUniversityInfo(person.university)?.short || person.university].filter(Boolean).join(', ')}</span>
                      <span className="grad-tags">
                        {person.country && <span>{person.country}</span>}
                        {isClassmate && <span className="is-yours">Your department</span>}
                        {isMentor(person) && <span className="is-mentor"><Handshake className="w-3.5 h-3.5" /> Mentor</span>}
                      </span>
                    </span>
                    {year && <span className="sr-only">Class of {year}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <AutoMore shown={shown.length} total={found.length} onMore={() => setPages((now) => now + 1)} />

        <section className="mt-14">
          <h2 className="section-title">Where our graduates studied</h2>
          <div className="mt-5 grid lg:grid-cols-2 gap-4 sm:gap-6">
            {([['Universities', universityCounts, 'university'], ['Departments', departmentCounts, 'department']] as const).map(([title, rows, field]) => (
              <div key={title} className="card p-5 sm:p-7">
                <h3 className="display text-xl font-bold navy">{title}</h3>
                <ul className="mt-4 space-y-3">
                  {rows.slice(0, 6).map(([name, count]) => (
                    <li key={name}>
                      <button type="button" onClick={() => jumpTo({ [field]: name })} className="group w-full text-left cursor-pointer">
                        <span className="flex justify-between gap-3 text-base"><span className="font-semibold text-slate-800 group-hover:text-blue-700">{name}</span><span className="text-slate-500">{count}</span></span>
                        <span className="block h-2 mt-1.5 rounded-full bg-slate-200 overflow-hidden"><span data-grow className="block h-full origin-left rounded-full bg-blue-600" style={{ width: `${Math.max(4, (count / rows[0][1]) * 100)}%` }} /></span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
};
