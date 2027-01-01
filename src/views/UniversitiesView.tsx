import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { unitOf, unitsOf } from '../data/faculties';
import { Heart, Search } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { AutoMore } from '../components/AutoMore';
import logoColors from '../data/logoColors.json';
import { useSpotlight, useTypedExamples } from '../motion/motion';
import { isReturning } from '../utils/returning';
import { CountHero, Marquee } from '../components/CountHero';
import { UniversityLogo } from '../components/UniversityLogo';
import { getUniversityInfo, matchesUniversitySearch } from '../data/universityInfo';

interface UniversitiesViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
}

const TYPES = ['All', 'Public', 'Private', 'International'] as const;
const PAGE_SIZE = 30;
const COLORS = logoColors as Record<string, string>;

/** How the list looked when a university was opened, so Back does not start from the top again. */
let left: { search: string; type: (typeof TYPES)[number]; sortBy: 'known' | 'name' | 'oldest' | 'departments'; visible: number; scroll: number } | null = null;

const key = (value?: string) => (value || '').trim().toLowerCase();
const countBy = <T,>(rows: T[], get: (row: T) => string | undefined) => {
  const counts = new Map<string, number>();
  rows.forEach((row) => counts.set(key(get(row)), (counts.get(key(get(row))) || 0) + 1));
  return counts;
};

export const UniversitiesView: React.FC<UniversitiesViewProps> = ({ onNavigate }) => {
  const { universities, departments, alumni, toggleFollowUniversity, isFollowingUniversity } = useData();
  const { currentUser } = useAuth();
  const [before] = useState(() => (isReturning() ? left : null));
  const [search, setSearch] = useState(before?.search || '');
  const [type, setType] = useState<(typeof TYPES)[number]>(before?.type || 'All');
  const [sortBy, setSortBy] = useState<'known' | 'name' | 'oldest' | 'departments'>(before?.sortBy || 'known');
  const [visible, setVisible] = useState(before?.visible || PAGE_SIZE);
  const grid = useRef<HTMLUListElement>(null);
  useSpotlight(grid, 1300);
  useLayoutEffect(() => {
    if (before) window.scrollTo({ top: before.scroll, behavior: 'instant' });
  }, [before]);
  const openUniversity = (name: string) => {
    left = { search, type, sortBy, visible, scroll: window.scrollY };
    onNavigate('universityDetail', { name });
  };
  const searchBox = useTypedExamples(['BUET', 'Dhaka University', 'Sylhet', 'NSU', 'Rajshahi']);

  const rows = useMemo(() => {
    const alumniCounts = countBy(alumni.filter((a) => a.status === 'APPROVED'), (a) => a.university);
    const departmentSets = new Map<string, Set<string>>();
    departments.forEach((d) => {
      if (d.status === 'Inactive') return;
      const names = departmentSets.get(key(d.university)) || new Set<string>();
      names.add(key(d.name).replace(/&/g, 'and'));
      departmentSets.set(key(d.university), names);
    });
    const unique = new Map(universities.filter((u) => u.status !== 'Inactive' && u.name).map((u) => [key(u.name), u]));
    return Array.from(unique.values()).map((u) => {
      const info = getUniversityInfo(u.name);
      return {
        ...u,
        short: u.shortName || info?.short || '',
        established: info?.established || '',
        place: info?.location || u.location || '',
        hasLogo: Boolean(info?.logo),
        alumniTotal: alumniCounts.get(key(u.name)) || 0,
        departmentTotal: departmentSets.get(key(u.name))?.size || 0,
      };
    });
  }, [universities, departments, alumni]);

  // The best-known logos pass by in the opening. Kept to a few, so phones stay quick.
  const parade = useMemo(() => rows.filter((u) => u.hasLogo).slice(0, 36), [rows]);

  const filtered = useMemo(
    () =>
      rows
        .filter((u) => (type === 'All' || u.type === type) && matchesUniversitySearch(u.name, search))
        .sort((a, b) => {
          if (sortBy === 'oldest') return (a.established || '9999').localeCompare(b.established || '9999') || a.name.localeCompare(b.name);
          if (sortBy === 'departments') return b.departmentTotal - a.departmentTotal || a.name.localeCompare(b.name);
          if (sortBy === 'known')
            return (
              b.alumniTotal - a.alumniTotal ||
              Number(b.hasLogo) - Number(a.hasLogo) ||
              (a.established || '9999').localeCompare(b.established || '9999') ||
              a.name.localeCompare(b.name)
            );
          return a.name.localeCompare(b.name);
        }),
    [rows, type, search, sortBy]
  );

  return (
    <>
    <CountHero
      title="Universities"
      total={rows.length}
      unit="universities, one place"
      text="Pick yours to see its departments, its graduates, and what is in the news."
      facts={[['public', rows.filter((u) => u.type === 'Public').length], ['private', rows.filter((u) => u.type === 'Private').length], ['departments across them', rows.reduce((sum, u) => sum + u.departmentTotal, 0)]]}
    >
      {[0, 1].map((row) => (
        <Marquee key={row} reverse={row === 1} seconds={80 + row * 20}>
          {parade.filter((_, index) => index % 2 === row).map((u) => (
            <span key={u.id} className="marquee-logo"><UniversityLogo name={u.name} logoUrl={u.logoUrl} size="lg" /></span>
          ))}
        </Marquee>
      ))}
    </CountHero>
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-10">
      <div className="flex flex-col lg:flex-row gap-3">
        <label className="relative flex-1">
          <span className="sr-only">Search universities</span>
          <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            ref={searchBox}
            value={search}
            onChange={(e) => { setSearch(e.target.value); setVisible(PAGE_SIZE); }}
            placeholder="Name, short name or city, e.g. BUET"
            className="account-input account-input-icon"
          />
        </label>
        <div className="segmented" role="group" aria-label="Type of university">
          {TYPES.map((option) => (
            <button key={option} type="button" aria-pressed={type === option} onClick={() => { setType(option); setVisible(PAGE_SIZE); }}>
              {option}
            </button>
          ))}
        </div>
        <select aria-label="Sort by" value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="account-input lg:w-52 cursor-pointer">
          <option value="known">Most graduates here</option>
          <option value="name">Name</option>
          <option value="oldest">Oldest first</option>
          <option value="departments">Most departments</option>
        </select>
      </div>

      <p className="mt-6 text-sm text-slate-500" aria-live="polite">{filtered.length} {filtered.length === 1 ? 'university' : 'universities'}</p>

      <ul ref={grid} data-lively className="campus-grid mt-3 grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
        {filtered.slice(0, visible).map((u) => {
          const following = isFollowingUniversity(u.name);
          return (
            <li key={`${type}-${sortBy}-${u.id}`} style={{ ['--campus' as string]: COLORS[u.name] }} className="card campus-card relative group">
              <button type="button" onClick={() => openUniversity(u.name)} className="w-full h-full px-3 pt-5 pb-4 sm:p-5 sm:pr-14 flex flex-col sm:flex-row items-center sm:items-start gap-3 sm:gap-4 text-center sm:text-left cursor-pointer">
                <UniversityLogo name={u.name} logoUrl={u.logoUrl} size="md" className="max-sm:w-20 max-sm:h-20 max-sm:rounded-3xl max-sm:border-0" />
                <span className="min-w-0">
                  <span className="block text-[0.9375rem] sm:text-base font-bold text-slate-900 leading-snug group-hover:text-blue-700">{u.name}</span>
                  <span className="block text-[0.8125rem] sm:text-sm text-slate-500 mt-1">
                    {[u.type, u.established && `since ${u.established}`].filter(Boolean).join(', ')}
                  </span>
                  {u.place && <span className="hidden sm:block text-sm text-slate-500">{u.place}</span>}
                  <span className="block text-[0.8125rem] sm:text-sm font-semibold text-blue-700 sm:text-slate-700 mt-1.5 sm:mt-2.5">
                    {[
                      u.departmentTotal > 0 && `${u.departmentTotal} ${u.departmentTotal === 1 ? unitOf(u.name) : unitsOf(u.name)}`,
                      u.alumniTotal > 0 && `${u.alumniTotal} ${u.alumniTotal === 1 ? 'graduate' : 'graduates'} here`,
                    ].filter(Boolean).join(' · ') || 'Be the first graduate to join'}
                  </span>
                </span>
              </button>
              <button
                type="button"
                aria-pressed={following}
                aria-label={following ? `Unfollow ${u.name}` : `Follow ${u.name}`}
                title={following ? 'Unfollow' : 'Follow'}
                onClick={() => (currentUser ? toggleFollowUniversity(u.name) : onNavigate('account', { mode: 'login' }))}
                className={`absolute top-1 right-1 sm:top-4 sm:right-4 w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${following ? 'text-rose-600' : 'text-slate-400 hover:text-rose-600 hover:bg-slate-100'}`}
              >
                <Heart className={`w-5 h-5 ${following ? 'fill-current' : ''}`} />
              </button>
            </li>
          );
        })}
      </ul>

      {filtered.length === 0 && (
        <p className="mt-6 text-base text-slate-600">
          No university matches “{search}”.
          <button type="button" onClick={() => { setSearch(''); setType('All'); }} className="ml-2 link-more">Clear search</button>
        </p>
      )}
      <AutoMore shown={Math.min(visible, filtered.length)} total={filtered.length} onMore={() => setVisible((v) => v + PAGE_SIZE)} />
    </div>
    </>
  );
};
