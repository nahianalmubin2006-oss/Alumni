import React, { useMemo, useState } from 'react';
import { capital, degreeOf, unitOf } from '../data/faculties';
import { ArrowRight, UserPlus, Users } from 'lucide-react';
import { CountUp } from '../motion/CountUp';
import { SearchSelect } from './SearchSelect';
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
      className="card mt-7 sm:mt-8 max-w-xl p-5 sm:p-6 max-sm:rounded-[1.75rem]"
    >
      <h2 className="display font-bold navy text-2xl">Find your batch</h2>
      <p className="text-sm text-slate-500 mt-0.5">See who is already here, then add yourself.</p>

      <div className="grid grid-cols-6 gap-3 mt-4">
        <div className="col-span-6">
          <span className="text-xs font-bold text-slate-600 block mb-1">University</span>
          <SearchSelect
            kind="university"
            label="University"
            value={university}
            options={universityNames}
            onChange={(name) => {
              setUniversity(name);
              setDepartment('');
            }}
            className={fieldClass}
          />
        </div>
        <div className="col-span-4 min-w-0">
          <span className="text-xs font-bold text-slate-600 block mb-1">{capital(unitOf(university))}</span>
          <SearchSelect kind="department" noun={unitOf(university)} note={(name) => degreeOf(university, name)} label={capital(unitOf(university))} value={department} options={departmentNames} onChange={setDepartment} className={fieldClass} />
        </div>
        <label className="col-span-2 min-w-0 block">
          <span className="text-xs font-bold text-slate-600 block mb-1"><span className="hidden sm:inline">Graduation year</span><span className="sm:hidden">Year</span></span>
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
              <b className="navy"><CountUp value={matches.length} /> {matches.length === 1 ? 'graduate' : 'graduates'}</b>{' '}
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
          className="btn btn-join flex-1"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add my profile</span>
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => onNavigate('departmentBatch', { dept: department, uni: university, batch: year })}
          className="btn btn-secondary flex-1"
        >
          <Users className="w-4 h-4" />
          <span>{ready ? 'See my batch' : `Pick ${unitOf(university)} and year`}</span>
          {ready && <ArrowRight className="w-4 h-4" />}
        </button>
      </div>
    </section>
  );
};
