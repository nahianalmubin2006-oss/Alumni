import React, { useEffect, useRef, useState } from 'react';
import { capital, degreeOf, facultiesOf, hasFaculties, unitOf } from '../../data/faculties';
import { Check, Plus, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ALL_DIRECTORY_UNIVERSITIES, RAW_DEPARTMENT_CATALOG } from '../../data/initialData';
import { skillIdeas } from '../../member/questions';
import type { UserProfile } from '../../types';
import { webLink } from '../../utils/webLink';
import { SearchSelect } from '../SearchSelect';

export type EditPart = 'name' | 'about' | 'study' | 'work' | 'place' | 'skills' | 'links';

const TITLES: Record<EditPart, string> = {
  name: 'Your name', about: 'In your own words', study: 'Where you studied', work: 'What you do', place: 'Where you live', skills: 'Ask me about', links: 'Links',
};
const EVERYTHING: EditPart[] = ['name', 'about', 'work', 'place', 'study', 'skills', 'links'];
const UNIVERSITIES = ALL_DIRECTORY_UNIVERSITIES.map((u) => u.name);
const DEPARTMENTS = Array.from(new Set(RAW_DEPARTMENT_CATALOG.map((d) => d.name)));
const LEVELS = ['Undergraduate (Bachelor’s)', 'Postgraduate (Master’s)', 'MPhil (Master of Philosophy)', 'Doctoral (PhD / Postdoc)', 'Diploma / Executive Track'];

type Draft = Pick<UserProfile,
  'name' | 'bio' | 'profileType' | 'university' | 'department' | 'degreeTitle' | 'educationLevel' | 'graduationYear' | 'studentYear' | 'expectedGraduation' | 'studentId'
  | 'jobRole' | 'company' | 'city' | 'country' | 'skills' | 'linkedin' | 'portfolioUrl'>;
type TextField = { [K in keyof Draft]: Draft[K] extends string | undefined ? K : never }[keyof Draft] & string;

const FIELDS: Record<EditPart, Array<keyof Draft>> = {
  name: ['name'],
  about: ['bio'],
  study: ['profileType', 'university', 'department', 'degreeTitle', 'educationLevel', 'graduationYear', 'studentYear', 'expectedGraduation', 'studentId'],
  work: ['jobRole', 'company'],
  place: ['city', 'country'],
  skills: ['skills'],
  links: ['linkedin', 'portfolioUrl'],
};

/** Changes one part of a profile, or all of it, in one small window over the page. */
export const ProfileEditor: React.FC<{ part: EditPart | 'all'; onClose: () => void; onSaved: () => void }> = ({ part, onClose, onSaved }) => {
  const { userProfile, updateProfileData } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<Draft>(() => ({ ...(userProfile as UserProfile), skills: userProfile?.skills || [] }));
  const [newSkill, setNewSkill] = useState('');
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => dialog.current?.showModal(), []);
  if (!userProfile) return null;

  const parts = part === 'all' ? EVERYTHING : [part];
  const isStudent = draft.profileType === 'Student';
  const set = (changes: Partial<Draft>) => setDraft((now) => ({ ...now, ...changes }));

  const field = (name: TextField, label: string, options: { placeholder?: string; max?: number; autoComplete?: string; numeric?: boolean; required?: boolean } = {}) => (
    <label className="block" key={name}>
      <span className="field-label">{label}</span>
      <input
        value={(draft[name] as string) || ''}
        onChange={(e) => set({ [name]: e.target.value } as Partial<Draft>)}
        maxLength={options.max || 160}
        placeholder={options.placeholder}
        autoComplete={options.autoComplete || 'off'}
        inputMode={options.numeric ? 'numeric' : undefined}
        required={options.required}
        className="account-input text-base"
      />
    </label>
  );
  const toggleSkill = (value: string) => {
    const text = value.trim().slice(0, 50);
    const now = draft.skills || [];
    if (!text) return;
    set({ skills: now.includes(text) ? now.filter((s) => s !== text) : now.length < 12 ? [...now, text] : now });
    setNewSkill('');
  };

  const body: Record<EditPart, React.ReactNode> = {
    name: field('name', 'Full name', { max: 120, autoComplete: 'name', required: true }),
    about: (
      <label className="block">
        <span className="field-label">What do you do now, and what do you remember from campus?</span>
        <textarea value={draft.bio || ''} onChange={(e) => set({ bio: e.target.value })} rows={4} maxLength={600} className="account-input text-base leading-relaxed" />
      </label>
    ),
    work: <div className="grid sm:grid-cols-2 gap-4">{field('jobRole', 'Role', { placeholder: 'e.g. Structural engineer', autoComplete: 'organization-title' })}{field('company', 'Workplace', { autoComplete: 'organization' })}</div>,
    place: <div className="grid grid-cols-2 gap-4">{field('city', 'City', { max: 80, autoComplete: 'address-level2' })}{field('country', 'Country', { max: 80, autoComplete: 'country-name' })}</div>,
    study: (
      <div className="space-y-4">
        {(userProfile.role === 'STUDENT' || userProfile.role === 'ALUMNI') && (
          <div className="segmented" role="group" aria-label="Studying or graduated">
            {([['Student', 'Still studying'], ['Alumni', 'Graduated']] as const).map(([type, label]) => (
              <button key={type} type="button" aria-pressed={draft.profileType === type} onClick={() => set({ profileType: type })}>{label}</button>
            ))}
          </div>
        )}
        <div><span className="field-label">University</span><SearchSelect kind="university" label="University" value={draft.university || ''} options={UNIVERSITIES} onChange={(university) => set(hasFaculties(university) !== hasFaculties(draft.university) ? { university, department: '' } : { university })} onOther={(university) => university && set({ university })} /></div>
        <div><span className="field-label">{capital(unitOf(draft.university))}</span><SearchSelect kind="department" noun={unitOf(draft.university)} note={(name) => degreeOf(draft.university, name)} label={capital(unitOf(draft.university))} value={draft.department || ''} options={facultiesOf(draft.university).length ? facultiesOf(draft.university) : DEPARTMENTS} onChange={(department) => set({ department })} onOther={(department) => department && set({ department })} /></div>
        <div className="grid grid-cols-2 gap-4">
          {isStudent
            ? <>{field('studentYear', 'Current year', { placeholder: 'e.g. 3rd year', max: 60 })}{field('expectedGraduation', 'Finishing in', { placeholder: 'e.g. 2028', max: 10, numeric: true })}</>
            : <>{field('graduationYear', 'Graduated in', { placeholder: 'e.g. 2016', max: 4, numeric: true })}{field('degreeTitle', 'Degree', { placeholder: 'e.g. BSc in Civil' })}</>}
        </div>
        <label className="block">
          <span className="field-label">Level</span>
          <select value={draft.educationLevel || ''} onChange={(e) => set({ educationLevel: e.target.value })} className="account-input text-base cursor-pointer">
            {[...new Set([draft.educationLevel || LEVELS[0], ...LEVELS])].map((level) => <option key={level} value={level}>{level}</option>)}
          </select>
        </label>
        {field('studentId', 'Student ID (only you and an administrator see this)', { max: 60 })}
        {userProfile.isVerifiedAlumni && <p className="text-base text-slate-600">If you change your university, department or year, your verified badge comes off until it has been checked again.</p>}
      </div>
    ),
    skills: (
      <div>
        <div className="flex flex-wrap gap-2">
          {[...new Set([...(draft.skills || []), ...skillIdeas(draft.department)])].map((skill) => {
            const chosen = (draft.skills || []).includes(skill);
            return <button key={skill} type="button" aria-pressed={chosen} onClick={() => toggleSkill(skill)} className="editor-chip">{chosen ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />} {skill}</button>;
          })}
        </div>
        <div className="mt-3 flex gap-2">
          <input
            value={newSkill}
            onChange={(e) => setNewSkill(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); toggleSkill(newSkill); } }}
            maxLength={50}
            aria-label="Something else"
            placeholder="Something else"
            className="account-input text-base"
          />
          <button type="button" onClick={() => toggleSkill(newSkill)} disabled={!newSkill.trim()} className="btn btn-secondary">Add</button>
        </div>
      </div>
    ),
    links: <div className="space-y-4">{field('linkedin', 'LinkedIn', { placeholder: 'linkedin.com/in/your-name', max: 500 })}{field('portfolioUrl', 'Website', { placeholder: 'Your own page, if you have one', max: 500 })}</div>,
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Something typed but not added yet is clearly meant to be kept.
    const skills = newSkill.trim() && !(draft.skills || []).includes(newSkill.trim()) ? [...(draft.skills || []), newSkill.trim()] : draft.skills;
    const names = parts.flatMap((one) => FIELDS[one]);
    const changes = Object.fromEntries(names.map((name) => {
      const value = name === 'skills' ? skills : draft[name];
      return [name, typeof value === 'string' ? value.trim() : value ?? ''];
    })) as Partial<UserProfile>;

    if (names.includes('name') && !changes.name) return setProblem('Your name cannot be empty.');
    if (names.includes('university') && (!changes.university || !changes.department)) return setProblem(`Choose your university and ${unitOf(changes.university || draft.university)}.`);
    if (!isStudent && changes.graduationYear && !/^(19|20)\d\d$/.test(changes.graduationYear)) return setProblem('Write the year you graduated, such as 2016.');
    for (const link of ['linkedin', 'portfolioUrl'] as const) {
      if (changes[link] && !webLink(changes[link])) return setProblem('One of the links does not look like a web address.');
    }
    setSaving(true);
    setProblem('');
    try {
      await updateProfileData(changes);
      onSaved();
      dialog.current?.close();
    } catch {
      setProblem('That could not be saved. Check your connection and try again.');
      setSaving(false);
    }
  };

  return (
    <dialog ref={dialog} aria-label={part === 'all' ? 'Edit profile' : TITLES[part]} className="search-list editor" onClose={(e) => e.target === dialog.current && onClose()} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <form onSubmit={save} className="editor-form">
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-4">
          <h2 className="display text-2xl font-bold">{part === 'all' ? 'Edit profile' : TITLES[part]}</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <div className="editor-body">
          {parts.map((one) => (
            <section key={one}>
              {part === 'all' && <h3 className="display text-lg font-bold mb-3">{TITLES[one]}</h3>}
              {body[one]}
            </section>
          ))}
        </div>
        <div className="editor-foot">
          {problem && <p role="alert" className="text-base font-semibold text-rose-700 mb-3">{problem}</p>}
          <button type="submit" disabled={saving} className="btn btn-primary w-full">{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </dialog>
  );
};
