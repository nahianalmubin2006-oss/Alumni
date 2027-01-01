import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Lock, LockOpen, Plus } from 'lucide-react';
import { SearchSelect } from '../components/SearchSelect';
import { Sheet } from '../components/community/Sheet';
import { UniversityLogo } from '../components/UniversityLogo';
import { useData } from '../context/DataContext';
import { capital, unitOf, unitsOf } from '../data/faculties';
import { getUniversityInfo } from '../data/universityInfo';
import { checkFact, describeChange, findBatch, findDepartment } from '../member/facts';
import type { ChangeRequest } from '../types';
import { isStaff } from './powers';
import { loadProposals, loadSeat, loadSuggestions, openSeat, propose, saveBatch, saveDepartment, saveUniversity, settleProposal, settleSuggestion, type CampusText, type Seat } from './store';
import { Ask, Field, Loading, Nothing, Title, useList, when, why, type SectionProps } from './parts';
import { RAW_DEPARTMENT_CATALOG } from '../data/initialData';
import { plainKey } from '../member/belonging';

export const groupOf = (name: string) => RAW_DEPARTMENT_CATALOG.find((d) => plainKey(d.name) === plainKey(name))?.group || 'Other';
const TEXTS = { overview: 'About', description: 'About', location: 'Where', website: 'Website', shortName: 'Short name', established: 'Started in', logoUrl: 'Logo (web address of the picture)' } as const;
type Key = keyof typeof TEXTS;

/** A few lines of text about a place. Sends only what was changed. */
const TextForm: React.FC<{ keys: Key[]; now: CampusText; save: string; onSave: (changes: CampusText, note: string) => Promise<void>; say: SectionProps['say']; note?: boolean }> = ({ keys, now, save, onSave, say, note }) => {
  const [draft, setDraft] = useState<CampusText>({});
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const changes = Object.fromEntries(Object.entries(draft).filter(([key, value]) => (value || '').trim() !== (now[key as Key] || '').trim())) as CampusText;
  const go = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try { await onSave(changes, words); setDraft({}); setWords(''); } catch (error) { say(why(error), true); }
    setBusy(false);
  };
  return (
    <form onSubmit={go}>
      {keys.map((key) => {
        const value = draft[key] ?? now[key] ?? '';
        const change = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft({ ...draft, [key]: e.target.value });
        return <Field key={key} label={TEXTS[key]}>{key === 'overview' || key === 'description' ? <textarea rows={5} maxLength={3900} value={value} onChange={change} className="account-input text-base" /> : <input maxLength={key === 'shortName' || key === 'established' ? 40 : key === 'location' ? 200 : 500} value={value} onChange={change} className="account-input text-base" />}</Field>;
      })}
      {note && <Field label="A word to the department’s admin"><input maxLength={500} value={words} onChange={(e) => setWords(e.target.value)} className="account-input text-base" /></Field>}
      <button type="submit" disabled={busy || Object.keys(changes).length === 0} className="btn btn-primary mt-5">{busy ? 'Saving…' : save}</button>
    </form>
  );
};

/** One department: its page, its batches, and the door for the university's admin. */
const DepartmentPage: React.FC<SectionProps & { university: string; name: string }> = ({ me, say, university, name }) => {
  const { departments, batches } = useData();
  const [seat, setSeat] = useState<Seat | null | undefined>(undefined);
  const [year, setYear] = useState('');
  const [facts, setFacts] = useState({ batchName: '', studentsCount: '', historicalMilestones: '' });
  const load = () => loadSeat(university, name).then((found) => setSeat(found || null), () => setSeat(null));
  useEffect(() => { setSeat(undefined); void load(); }, [university, name]);
  const now = findDepartment(departments, university, name) || ({} as CampusText);
  const mustAsk = me.role === 'UNIVERSITY_ADMIN' && Boolean(seat) && !seat!.open;
  const batch = findBatch(batches, university, name, year);
  useEffect(() => setFacts({ batchName: batch?.batchName || '', studentsCount: batch?.studentsCount ? String(batch.studentsCount) : '', historicalMilestones: batch?.historicalMilestones || '' }), [batch?.id, year]);
  const validYear = /^(19|20)\d\d$/.test(year);

  const saveYear = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const wanted = (['batchName', 'studentsCount', 'historicalMilestones'] as const).filter((key) => facts[key].trim());
      const checked = wanted.map((key) => { const found = checkFact(key, facts[key]); if (found.problem) throw new Error(found.problem); return [key, found.value]; });
      await saveBatch(me, university, name, year, Object.fromEntries(checked), batches, me.name);
      say(`The class of ${year} is saved.`);
    } catch (error) { say(why(error), true); }
  };
  if (seat === undefined) return <Loading />;
  return (
    <>
      {seat && me.role !== 'DEPARTMENT_ADMIN' && <p className="admin-talk">{seat.name} looks after this {unitOf(university)}. {me.role === 'UNIVERSITY_ADMIN' && (seat.open ? 'You may edit it too.' : 'What you write here goes to them first.')}</p>}
      {seat && me.role === 'DEPARTMENT_ADMIN' && (
        <div className="admin-talk flex flex-wrap items-center justify-between gap-3">
          <span>{seat.open ? 'Your university’s admin may edit this department directly.' : 'Your university’s admin has to ask you before changing anything here.'}</span>
          <button type="button" onClick={() => openSeat(university, name, !seat.open).then(() => setSeat({ ...seat, open: !seat.open }), (error) => say(why(error), true))} className="btn btn-secondary">{seat.open ? <><Lock className="w-4 h-4" /> Ask me first</> : <><LockOpen className="w-4 h-4" /> Let them edit</>}</button>
        </div>
      )}
      <TextForm key={name} keys={['description', 'established', 'website', 'logoUrl']} now={now} say={say} note={mustAsk} save={mustAsk ? 'Send to the department’s admin' : 'Save'}
        onSave={async (changes, note) => {
          if (mustAsk) { await propose(me, university, name, changes, note); say('Sent. It goes online when they say yes.'); }
          else { await saveDepartment(me, university, name, groupOf(name), changes); say('Saved. It is on the site now.'); }
        }} />
      {!mustAsk && (
        <form onSubmit={saveYear} className="mt-8 border-t border-slate-200 pt-6">
          <h3 className="text-lg font-bold">A batch</h3>
          <Field label="Graduation year"><input inputMode="numeric" maxLength={4} value={year} onChange={(e) => setYear(e.target.value)} placeholder="2015" className="account-input text-base" /></Field>
          {validYear && (
            <>
              <Field label="What the batch calls itself"><input maxLength={60} value={facts.batchName} onChange={(e) => setFacts({ ...facts, batchName: e.target.value })} className="account-input text-base" /></Field>
              <Field label="How many they were"><input inputMode="numeric" value={facts.studentsCount} onChange={(e) => setFacts({ ...facts, studentsCount: e.target.value })} className="account-input text-base" /></Field>
              <Field label="What nobody should forget"><textarea rows={3} maxLength={400} value={facts.historicalMilestones} onChange={(e) => setFacts({ ...facts, historicalMilestones: e.target.value })} className="account-input text-base" /></Field>
              <button type="submit" className="btn btn-primary mt-5">Save the batch</button>
            </>
          )}
        </form>
      )}
    </>
  );
};

export const Campus: React.FC<SectionProps> = (props) => {
  const { me, say, onCount } = props;
  const { universities, departments } = useData();
  const staff = isStaff(me, 'content');
  const [university, setUniversity] = useState(staff ? '' : me.university);
  const [department, setDepartment] = useState(me.role === 'DEPARTMENT_ADMIN' ? me.department : '');
  const [adding, setAdding] = useState<'university' | 'department' | null>(null);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('Public');
  useEffect(() => onCount(0), [onCount]);
  const names = useMemo(() => [...new Set(universities.map((u) => u.name))].sort(), [universities]);
  const subjects = useMemo(() => [...new Set(departments.filter((d) => plainKey(d.university) === plainKey(university)).map((d) => d.name))].sort(), [departments, university]);
  const record = universities.find((u) => u.name === university);
  const info = getUniversityInfo(university);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = newName.trim();
    try {
      if (adding === 'university') {
        if (names.some((n) => plainKey(n) === plainKey(name))) throw new Error('This university is already in the list.');
        await saveUniversity(me, name, { location: '' }, { type: newType });
        setUniversity(name);
      } else {
        if (subjects.some((n) => plainKey(n) === plainKey(name))) throw new Error(`This ${unitOf(university)} is already in the list.`);
        await saveDepartment(me, university, name, groupOf(name), { status: 'Active' });
        setDepartment(name);
      }
      say(`${name} is in the list now.`);
      setAdding(null);
      setNewName('');
    } catch (error) { say(why(error), true); }
  };

  if (me.role === 'DEPARTMENT_ADMIN') {
    return (
      <>
        <Title title={me.department} text={me.university} />
        <section className="admin-card mt-6"><DepartmentPage {...props} university={me.university} name={me.department} /></section>
      </>
    );
  }
  return (
    <>
      <Title title={staff ? 'Universities and departments' : 'My university'} text={staff ? 'What the public pages say about every campus.' : me.university}>
        {staff && <button type="button" onClick={() => setAdding('university')} className="btn btn-secondary"><Plus className="w-4 h-4" /> University</button>}
      </Title>
      {staff && <div className="mt-6 max-w-xl"><SearchSelect kind="university" label="University" value={university} options={names} onChange={(name) => { setUniversity(name); setDepartment(''); }} /></div>}
      {!university ? <Nothing>Choose a university to edit its page.</Nothing> : (
        <div className="admin-split mt-6">
          <section className="admin-card">
            <div className="flex items-center gap-3"><UniversityLogo name={university} logoUrl={record?.logoUrl} size="sm" /><h2 className="display text-xl font-bold leading-tight">{university}</h2></div>
            <TextForm key={university} keys={['overview', 'location', 'website', 'shortName', 'logoUrl']} say={say} save="Save"
              now={{ overview: record?.overview || info?.summary || '', location: record?.location || info?.location || '', website: record?.website || info?.website || '', shortName: record?.shortName || info?.short || '', logoUrl: /^https:/.test(record?.logoUrl || '') ? record!.logoUrl : '' }}
              onSave={async (changes) => { await saveUniversity(me, university, changes); say('Saved. It is on the site now.'); }} />
          </section>
          <section className="admin-card">
            <div className="flex items-center justify-between gap-3"><h2 className="display text-xl font-bold">{capital(unitsOf(university))} ({subjects.length})</h2><button type="button" onClick={() => setAdding('department')} className="btn btn-secondary"><Plus className="w-4 h-4" /> Add</button></div>
            <ul className="admin-list admin-scroll mt-3">{subjects.map((name) => <li key={name}><button type="button" onClick={() => setDepartment(name)} className="admin-person"><span className="flex-1 font-semibold">{name}</span><ChevronRight className="w-5 h-5 text-slate-400" /></button></li>)}</ul>
          </section>
        </div>
      )}
      {department && <Sheet key={department} title={department} onClose={() => setDepartment('')}><div className="p-5 sm:p-6 pt-2 sm:pt-2 admin-scroll"><DepartmentPage {...props} university={university} name={department} /></div></Sheet>}
      {adding && (
        <Sheet title={adding === 'university' ? 'A new university' : `A new ${unitOf(university)}`} onClose={() => setAdding(null)}>
          <form onSubmit={add} className="p-5 sm:p-6 pt-2 sm:pt-2">
            <Field label="Full name" hint="It cannot be renamed later, because every profile points to it."><input autoFocus required minLength={3} maxLength={180} value={newName} onChange={(e) => setNewName(e.target.value)} className="account-input text-base" /></Field>
            {adding === 'university' && <Field label="Kind"><select value={newType} onChange={(e) => setNewType(e.target.value)} className="account-input text-base"><option>Public</option><option>Private</option><option>International</option></select></Field>}
            <button type="submit" className="btn btn-primary mt-5">Add it</button>
          </form>
        </Sheet>
      )}
    </>
  );
};

/** What members wrote about their campus, and what a university's admin suggests to a department's. */
export const Suggestions: React.FC<SectionProps> = ({ me, say, onCount }) => {
  const { batches } = useData();
  const list = useList(() => loadSuggestions(me), say);
  const scoped = me.role === 'UNIVERSITY_ADMIN' || me.role === 'DEPARTMENT_ADMIN';
  const proposals = useList(() => (scoped ? loadProposals(me) : Promise.resolve([])), say);
  const [refusing, setRefusing] = useState<ChangeRequest | null>(null);
  const waiting = (proposals.data || []).filter((p) => p.status === 'PENDING');
  const count = (list.data?.length || 0) + (me.role === 'DEPARTMENT_ADMIN' ? waiting.length : 0);
  useEffect(() => onCount(count), [count, onCount]);
  const again = () => { void list.again(); void proposals.again(); };
  const act = (work: Promise<unknown>, text: string) => work.then(() => { say(text); again(); }, (error) => say((error as { code?: string })?.code === 'permission-denied' && me.role === 'UNIVERSITY_ADMIN' ? 'This department has its own admin, who decides about it.' : why(error), true));
  return (
    <>
      <Title title="Suggestions" text="What members know about their campus. It goes online only after you say yes." onAgain={again} />
      {waiting.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-bold">{me.role === 'DEPARTMENT_ADMIN' ? 'From your university’s admin' : 'Waiting for a department’s admin'}</h2>
          <ul className="mt-3 space-y-4">{waiting.map((p) => (
            <li key={p.id} className="admin-card is-waiting">
              <p className="text-sm text-slate-500">{p.byName}, {when(p.createdAt)}</p>
              <p className="display text-xl font-bold">{p.department}</p>
              <dl className="admin-facts mt-2">{Object.entries(p.changes).map(([key, value]) => <div key={key}><dt>{TEXTS[key as Key] || key}</dt><dd>{value || 'empty'}</dd></div>)}</dl>
              {p.note && <p className="admin-talk">{p.note}</p>}
              {me.role === 'DEPARTMENT_ADMIN' && <div className="mt-4 flex gap-2.5"><button type="button" onClick={() => act(settleProposal(me, p, true, groupOf(p.department)), 'It is on the site now.')} className="btn btn-primary">Put it online</button><button type="button" onClick={() => act(settleProposal(me, p, false, ''), 'Not used.')} className="btn btn-secondary">No</button></div>}
            </li>
          ))}</ul>
        </section>
      )}
      {!list.data ? <Loading /> : list.data.length === 0 ? <Nothing>Nothing is waiting.</Nothing> : (
        <ul className="mt-6 space-y-4">{list.data.map((r) => (
          <li key={r.id} className="admin-card is-waiting">
            <p className="text-sm text-slate-500">{r.requesterName}, {when(r.createdAt)}</p>
            <p className="display text-xl font-bold">{r.targetTitle}</p>
            <p className="mt-2 whitespace-pre-line break-words">{describeChange(r.newValue)}</p>
            {r.reason && <p className="admin-talk">{r.reason}</p>}
            <div className="mt-4 flex flex-wrap gap-2.5"><button type="button" onClick={() => act(settleSuggestion(me, r, true, '', batches, groupOf), 'It is on the site now.')} className="btn btn-primary">Put it online</button><button type="button" onClick={() => setRefusing(r)} className="btn btn-secondary">No</button></div>
          </li>
        ))}</ul>
      )}
      {refusing && <Ask title="Do not use this?" text={`${refusing.requesterName} sees what you write.`} reason="Why" suggestions={['We could not confirm it.', 'It is already on the page.']} yes="Do not use it" say={say} onClose={() => setRefusing(null)} onYes={async (text) => { await settleSuggestion(me, refusing, false, text, batches, groupOf); say('Not used.'); again(); }} />}
    </>
  );
};
