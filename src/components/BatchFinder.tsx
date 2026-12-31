import React, { useMemo, useState } from 'react';
import { ArrowRight, UserPlus, Users } from 'lucide-react';
import { useData } from '../context/DataContext';

interface BatchFinderProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
}

const normalize = (value?: string) =>
  (value || '').toLowerCase().replace(/&/g, 'and').replace(/\s+/g, ' ').trim();

const initials = (name: string) =>
  name.split(' ').filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase();

const LATEST_YEAR = new Date().getFullYear() + 4;
const YEARS = Array.from({ length: LATEST_YEAR - 1959 }, (_, i) => String(LATEST_YEAR - i));

/** Lets a visitor find their own graduating class and add themselves to it. */
export const BatchFinder: React.FC<BatchFinderProps> = ({ onNavigate }) => {
  const { universities, departments, alumni } = useData();
  const [university, setUniversity] = useState('University of Dhaka');
  const [department, setDepartment] = useState('');
  const [year, setYear] = useState('');

  const universityNames = useMemo(
    () => Array.from(new Set(universities.map((u) => u.name).filter(Boolean))).sort(),
    [universities]
  );

  const departmentNames = useMemo(() => {
    const byKey = new Map<string, string>();
    departments
      .filter((d) => normalize(d.university) === normalize(university))
      .forEach((d) => {
        if (d.name && !byKey.has(normalize(d.name))) byKey.set(normalize(d.name), d.name);
      });
    return Array.from(byKey.values()).sort();
  }, [departments, university]);

  const matches = useMemo(
    () =>
      alumni.filter(
        (a) =>
          a.status === 'APPROVED' &&
          normalize(a.university) === normalize(university) &&
          (!department || normalize(a.department) === normalize(department)) &&
          (!year || String(a.graduationYear || a.batch || '') === year)
      ),
    [alumni, university, department, year]
  );

  const ready = Boolean(university && department && year);
  const fieldClass = 'account-input text-sm font-semibold text-slate-800 cursor-pointer';

  return (
    <section
      aria-label="Find your batch"
      className="mt-7 max-w-2xl rounded-3xl bg-white border border-slate-200 shadow-xl shadow-blue-900/10 p-5 sm:p-6"
    >
      <h2 className="font-black navy text-lg">Find your batch</h2>
      <p className="text-sm text-slate-500 mt-0.5">See who is already here, then add yourself.</p>

      <div className="grid sm:grid-cols-6 gap-3 mt-4">
        <label className="sm:col-span-6 block">
          <span className="text-xs font-bold text-slate-600 block mb-1">University</span>
          <select
            className={fieldClass}
            value={university}
            onChange={(e) => {
              setUniversity(e.target.value);
              setDepartment('');
            }}
          >
            {universityNames.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className="sm:col-span-4 block">
          <span className="text-xs font-bold text-slate-600 block mb-1">Department</span>
          <select className={fieldClass} value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option value="">Choose your department</option>
            {departmentNames.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
        <label className="sm:col-span-2 block">
          <span className="text-xs font-bold text-slate-600 block mb-1">Graduation year</span>
          <select className={fieldClass} value={year} onChange={(e) => setYear(e.target.value)}>
            <option value="">Year</option>
            {YEARS.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4 flex items-center gap-3 min-h-9" aria-live="polite">
        {matches.length > 0 ? (
          <>
            <div className="flex -space-x-2 shrink-0" aria-hidden="true">
              {matches.slice(0, 4).map((a) => (
                <span
                  key={a.id}
                  className="avatar w-9 h-9 rounded-full border-2 border-white flex items-center justify-center text-[11px] font-bold"
                >
                  {initials(a.name)}
                </span>
              ))}
            </div>
            <p className="text-sm text-slate-600">
              <b className="navy">{matches.length} {matches.length === 1 ? 'graduate' : 'graduates'}</b>{' '}
              {ready ? 'from your batch' : 'found so far'}
            </p>
          </>
        ) : (
          <p className="text-sm text-slate-600">
            <b className="navy">No one here yet.</b> Be the first from {ready ? 'your batch' : 'this group'}.
          </p>
        )}
      </div>

      <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={() =>
            onNavigate('account', {
              mode: 'signup',
              type: 'Alumni',
              uni: university,
              ...(department ? { dept: department } : {}),
              ...(year ? { year } : {}),
            })
          }
          className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold px-5 py-3 rounded-xl transition cursor-pointer flex items-center justify-center gap-2"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add my profile</span>
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => onNavigate('departmentBatch', { dept: department, uni: university, batch: year })}
          className="flex-1 bg-white border border-slate-300 hover:border-blue-400 hover:text-blue-700 text-slate-700 text-sm font-bold px-5 py-3 rounded-xl transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Users className="w-4 h-4" />
          <span>{ready ? 'See my batch' : 'Pick department and year'}</span>
          {ready && <ArrowRight className="w-4 h-4" />}
        </button>
      </div>
    </section>
  );
};
