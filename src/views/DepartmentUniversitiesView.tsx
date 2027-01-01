import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import { isDepartmentMatch } from '../data/initialData';
import { getUniversityInfo, matchesUniversitySearch } from '../data/universityInfo';
import { UniversityLogo } from '../components/UniversityLogo';
import logoColors from '../data/logoColors.json';
import { useSpotlight } from '../motion/motion';
import { useData } from '../context/DataContext';

interface DepartmentUniversitiesViewProps {
  departmentName: string;
  departmentGroup: string;
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
}

const COLORS = logoColors as Record<string, string>;
const key = (value?: string) => (value || '').trim().toLowerCase();

export const DepartmentUniversitiesView: React.FC<DepartmentUniversitiesViewProps> = ({ departmentName, onNavigate, onBack }) => {
  const { departments, universities, alumni } = useData();
  const [search, setSearch] = useState('');
  const grid = useRef<HTMLUListElement>(null);
  useSpotlight(grid, 1300);

  const rows = useMemo(() => {
    const graduates = new Map<string, number>();
    alumni.forEach((a) => {
      if (a.status === 'APPROVED' && isDepartmentMatch(a.department, departmentName)) {
        graduates.set(key(a.university), (graduates.get(key(a.university)) || 0) + 1);
      }
    });
    const offered = new Set([
      ...departments.filter((d) => d.status !== 'Inactive' && isDepartmentMatch(d.name, departmentName)).map((d) => key(d.university)),
      ...graduates.keys(),
    ]);
    const unique = new Map(universities.filter((u) => u.status !== 'Inactive' && offered.has(key(u.name))).map((u) => [key(u.name), u]));
    return Array.from(unique.values())
      .map((u) => ({ ...u, graduates: graduates.get(key(u.name)) || 0, info: getUniversityInfo(u.name) }))
      .sort((a, b) => b.graduates - a.graduates || a.type.localeCompare(b.type) * -1 || a.name.localeCompare(b.name));
  }, [departments, universities, alumni, departmentName]);
  const shown = rows.filter((u) => matchesUniversitySearch(u.name, search));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <button type="button" onClick={() => (onBack ? onBack() : onNavigate('department'))} className="back-link">
        <ArrowLeft className="w-4 h-4" /> Departments
      </button>
      <h1 className="page-title mt-6">{departmentName}</h1>
      <p className="mt-3 text-lg text-slate-600">
        Taught at {rows.length} {rows.length === 1 ? 'university' : 'universities'} in our list.
      </p>

      {rows.length > 8 && (
        <label className="relative block mt-8 max-w-md">
          <span className="sr-only">Search universities</span>
          <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, short name or city" className="account-input account-input-icon" />
        </label>
      )}

      <ul ref={grid} data-lively className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {shown.map((u) => (
          <li key={u.id} style={{ ['--campus' as string]: COLORS[u.name] }} className="card campus-card relative">
            <button
              type="button"
              onClick={() => onNavigate('departmentProfile', { dept: departmentName, uni: u.name })}
              className="group relative w-full h-full p-5 flex items-start gap-4 text-left cursor-pointer"
            >
              <UniversityLogo name={u.name} logoUrl={u.logoUrl} size="md" />
              <span className="min-w-0">
                <span className="block text-base font-bold text-slate-900 leading-snug group-hover:text-blue-700">{u.name}</span>
                <span className="block text-sm text-slate-500 mt-1">{[u.type, u.info?.location].filter(Boolean).join(', ')}</span>
                {u.graduates > 0 && (
                  <span className="block text-sm font-semibold text-slate-700 mt-2">
                    {u.graduates} {u.graduates === 1 ? 'graduate' : 'graduates'} here
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="mt-8 text-base text-slate-600">{search ? `No university matches “${search}”.` : 'No university is listed for this subject yet.'}</p>}
    </div>
  );
};
