import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { Face } from '../components/Face';
import { SearchSelect } from '../components/SearchSelect';
import { Sheet } from '../components/community/Sheet';
import { useData } from '../context/DataContext';
import { getUniversityInfo } from '../data/universityInfo';
import { plainKey } from '../member/belonging';
import type { AlumniRecord } from '../types';
import { hasJoined } from '../utils/hasJoined';
import { isStaff } from './powers';
import { saveProfile } from './store';
import { Field, Nothing, Title, why, type SectionProps } from './parts';

const FIELDS: Array<[key: keyof AlumniRecord & string, label: string, long?: boolean]> = [
  ['name', 'Full name'], ['graduationYear', 'Graduation year'], ['jobRole', 'Work'], ['company', 'Where they work'], ['city', 'City'], ['country', 'Country'], ['linkedin', 'LinkedIn'], ['bio', 'About', true],
];
const noAccount = (person: AlumniRecord) => !hasJoined(person) || person.userId!.startsWith('admin_');

/** Profiles that were opened for graduates who have not come yet. */
export const Profiles: React.FC<SectionProps> = ({ me, say, onCount }) => {
  const { alumni, universities, departments } = useData();
  const [words, setWords] = useState('');
  const [size, setSize] = useState(40);
  const [draft, setDraft] = useState<Partial<AlumniRecord> | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => onCount(0), [onCount]);
  const staff = isStaff(me, 'content');
  const mine = useMemo(() => alumni.filter((a) => noAccount(a) && (staff || (plainKey(a.university) === plainKey(me.university) && (me.role === 'UNIVERSITY_ADMIN' || plainKey(a.department) === plainKey(me.department))))), [alumni, me, staff]);
  const q = words.trim().toLowerCase();
  const found = mine.filter((a) => !q || [a.name, a.university, getUniversityInfo(a.university)?.short, a.department, a.graduationYear, a.company].join(' ').toLowerCase().includes(q));
  const names = useMemo(() => [...new Set(universities.map((u) => u.name))].sort(), [universities]);
  const subjects = useMemo(() => [...new Set(departments.filter((d) => d.university === draft?.university).map((d) => d.name))].sort(), [departments, draft?.university]);
  const save = async (changes: Partial<AlumniRecord>, text: string) => {
    setBusy(true);
    try {
      const record = { ...draft, ...changes } as AlumniRecord;
      if (!record.name?.trim() || !record.university || !record.department) throw new Error('A name, a university and a department are needed.');
      await saveProfile(me, { ...record, name: record.name.trim() });
      say(text);
      setDraft(null);
    } catch (error) { say((error as { code?: string })?.code === 'permission-denied' ? 'This department has its own admin, who looks after these profiles.' : why(error), true); }
    setBusy(false);
  };
  return (
    <>
      <Title title="Open profiles" text="Profiles we opened for graduates who have no account yet. Correct them, hide them, or add one. Once someone takes theirs over, only they can edit it.">
        <button type="button" onClick={() => setDraft({ university: me.university, department: me.department, country: 'Bangladesh' })} className="btn btn-join"><Plus className="w-4 h-4" /> Add</button>
      </Title>
      <label className="relative block mt-6"><span className="sr-only">Search profiles</span><Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" /><input value={words} onChange={(e) => { setWords(e.target.value); setSize(40); }} placeholder={`Search ${mine.length} profiles`} className="account-input account-input-icon text-base" /></label>
      {found.length === 0 ? <Nothing>No profile here.</Nothing> : (
        <ul className="admin-list mt-4">{found.slice(0, size).map((a) => (
          <li key={a.id}><button type="button" onClick={() => setDraft(a)} className="admin-person">
            <Face name={a.name} photo={a.photoUrl} className="w-12 h-12 text-base" />
            <span className="min-w-0 flex-1"><b className="block truncate">{a.name}</b><span className="block text-sm text-slate-500 truncate">{[getUniversityInfo(a.university)?.short || a.university, a.department, a.graduationYear].filter(Boolean).join(', ')}</span></span>
            {a.status !== 'APPROVED' && <span className="admin-tag">Hidden</span>}
          </button></li>
        ))}</ul>
      )}
      {found.length > size && <button type="button" onClick={() => setSize(size + 80)} className="btn btn-secondary mt-4">Show more</button>}
      {draft && (
        <Sheet title={draft.id ? draft.name! : 'A new profile'} onClose={() => setDraft(null)}>
          <form className="p-5 sm:p-6 pt-2 sm:pt-2 admin-scroll" onSubmit={(e) => { e.preventDefault(); void save({}, 'Saved.'); }}>
            {!draft.id && <p className="text-base text-slate-600">Use only what is public, such as a university page, and ask people before adding anything private.</p>}
            {staff && !draft.id && <div className="mt-4"><p className="text-base font-semibold mb-1.5">University</p><SearchSelect kind="university" label="University" value={draft.university || ''} options={names} onChange={(university) => setDraft({ ...draft, university, department: '' })} /></div>}
            {me.role !== 'DEPARTMENT_ADMIN' && !draft.id && draft.university && <div className="mt-4"><p className="text-base font-semibold mb-1.5">Department</p><SearchSelect kind="department" label="Department" value={draft.department || ''} options={subjects} onChange={(department) => setDraft({ ...draft, department })} /></div>}
            {FIELDS.map(([key, label, long]) => {
              const props = { value: String(draft[key] || ''), onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft({ ...draft, [key]: e.target.value }), className: 'account-input text-base' };
              return <Field key={key} label={label}>{long ? <textarea rows={4} maxLength={2900} {...props} /> : <input maxLength={key === 'graduationYear' ? 4 : key === 'linkedin' ? 400 : key === 'name' ? 120 : 80} {...props} />}</Field>;
            })}
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button type="submit" disabled={busy} className="btn btn-primary">Save</button>
              {draft.id && <button type="button" disabled={busy} onClick={() => save({ status: draft.status === 'APPROVED' ? 'REJECTED' : 'APPROVED' }, draft.status === 'APPROVED' ? 'Nobody sees it any more.' : 'It can be seen again.')} className="btn btn-secondary">{draft.status === 'APPROVED' ? 'Hide from the site' : 'Show again'}</button>}
            </div>
          </form>
        </Sheet>
      )}
    </>
  );
};
