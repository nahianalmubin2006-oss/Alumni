import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { Sheet } from '../components/community/Sheet';
import { Face } from '../components/Face';
import { SearchSelect } from '../components/SearchSelect';
import { plainKey } from '../member/belonging';
import { capital, degreeOf, unitOf } from '../data/faculties';
import { useData } from '../context/DataContext';
import { mayAppoint, ROLE_NAMES, WORKS, type AdminPerson, type AdminRole, type Work } from './powers';
import { appoint, dismiss, findByEmail, loadAdmins, loadMembers, setWork, type Member } from './store';
import { Ask, Field, Loading, Nothing, Title, useList, useProof, why, type SectionProps } from './parts';

const KINDS: Array<{ role: AdminRole; text: string }> = [
  { role: 'CO_ADMIN', text: 'Helps you with the work you tick. Cannot touch you or other co-admins.' },
  { role: 'UNIVERSITY_ADMIN', text: 'Looks after one university. Asks the department’s admin before changing a department that has one.' },
  { role: 'DEPARTMENT_ADMIN', text: 'Looks after one department of one university, and nothing else.' },
];

const WorkList: React.FC<{ can: AdminPerson['can']; onChange: (can: AdminPerson['can']) => void }> = ({ can, onChange }) => (
  <fieldset className="mt-4">
    <legend className="text-base font-semibold">What may this person do?</legend>
    {WORKS.map(({ id, name, text }) => (
      <label key={id} className="admin-tick"><input type="checkbox" checked={can[id] === true} onChange={(e) => onChange({ ...can, [id]: e.target.checked })} /><span><b>{name}</b>{text}</span></label>
    ))}
  </fieldset>
);

const Appoint: React.FC<SectionProps & { prove: () => Promise<void>; taken: string[]; onDone: () => void; onClose: () => void }> = ({ me, say, prove, taken, onDone, onClose }) => {
  const { universities, departments } = useData();
  const roles = KINDS.filter((kind) => mayAppoint(me, kind.role));
  const [person, setPerson] = useState<Member | null>(null);
  const [role, setRole] = useState<AdminRole>(roles[0].role);
  const [university, setUniversity] = useState('');
  const [department, setDepartment] = useState('');
  const [can, setCan] = useState<AdminPerson['can']>({ community: true });
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const people = useList(loadMembers, say);
  const names = useMemo(() => [...new Set(universities.map((u) => u.name))].sort(), [universities]);
  const subjects = useMemo(() => [...new Set(departments.filter((d) => d.university === university).map((d) => d.name))].sort(), [departments, university]);
  const q = words.trim().toLowerCase();
  const found = q.length < 2 ? [] : (people.data || []).filter((p) => `${p.name} ${p.email}`.toLowerCase().includes(q) && p.status !== 'SUSPENDED' && p.role !== 'SUPER_ADMIN' && p.uid !== me.userId && !taken.includes(p.uid)).slice(0, 6);
  const ready = person && (role === 'CO_ADMIN' ? Object.values(can).some(Boolean) : university && (role === 'UNIVERSITY_ADMIN' || department));

  /** Starts from the person's own campus, spelled the way the lists spell it. */
  const choose = (one: Member) => {
    setPerson(one);
    const campus = names.find((name) => plainKey(name) === plainKey(one.university)) || '';
    setUniversity(campus);
    setDepartment(departments.find((d) => d.university === campus && plainKey(d.name) === plainKey(one.department))?.name || '');
  };
  const byEmail = async () => {
    try {
      const one = await findByEmail(words);
      if (!one) say('Nobody has an account with this address. Ask them to join first.', true);
      else if (taken.includes(one.uid)) say('This person is already an administrator.', true);
      else choose(one);
    } catch (error) { say(why(error), true); }
  };
  const go = async () => {
    setBusy(true);
    try {
      await prove();
      await appoint(me, person!, role, university, department, can);
      say(`${person!.name} is a ${ROLE_NAMES[role].toLowerCase()} now.`);
      onDone();
      onClose();
    } catch (error) {
      say((error as { code?: string })?.code === 'permission-denied' ? 'That was refused. The person must have an open account with a confirmed email, and not be an administrator yet.' : why(error), true);
      setBusy(false);
    }
  };
  return (
    <Sheet title="Add an administrator" onClose={onClose}>
      <div className="p-5 sm:p-6 pt-2 sm:pt-2 admin-scroll">
        {!person ? (
          <>
            <Field label="Who?" hint="They need an account on AlumniSphere first.">
              <span className="relative block"><Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" /><input autoFocus value={words} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void byEmail()} placeholder="Name or email" className="account-input account-input-icon text-base" /></span>
            </Field>
            <ul className="admin-list mt-3">{found.map((p) => <li key={p.uid}><button type="button" onClick={() => choose(p)} className="admin-person"><Face name={p.name} photo={p.photoUrl} className="w-10 h-10 text-sm" /><span className="min-w-0"><b className="block truncate">{p.name}</b><span className="block text-sm text-slate-500 truncate">{p.email}</span></span></button></li>)}</ul>
            {words.includes('@') && found.length === 0 && <button type="button" onClick={byEmail} className="btn btn-secondary mt-3">Look up this address</button>}
          </>
        ) : (
          <>
            <div className="admin-person"><Face name={person.name} photo={person.photoUrl} className="w-12 h-12 text-base" /><span className="min-w-0 flex-1"><b className="block truncate">{person.name}</b><span className="block text-sm text-slate-500 truncate">{person.email}</span></span><button type="button" onClick={() => setPerson(null)} className="link-more">Someone else</button></div>
            <fieldset className="mt-4">
              <legend className="text-base font-semibold">Which kind?</legend>
              {roles.map((kind) => <label key={kind.role} className="admin-tick"><input type="radio" name="kind" checked={role === kind.role} onChange={() => setRole(kind.role)} /><span><b>{ROLE_NAMES[kind.role]}</b>{kind.text}</span></label>)}
            </fieldset>
            {role === 'CO_ADMIN' ? <WorkList can={can} onChange={setCan} /> : (
              <>
                <div className="mt-4"><p className="text-base font-semibold mb-1.5">University</p><SearchSelect kind="university" label="University" value={university} options={names} onChange={(name) => { setUniversity(name); setDepartment(''); }} /></div>
                {role === 'DEPARTMENT_ADMIN' && university && <div className="mt-4"><p className="text-base font-semibold mb-1.5">{capital(unitOf(university))}</p><SearchSelect kind="department" noun={unitOf(university)} note={(name) => degreeOf(university, name)} label={capital(unitOf(university))} value={department} options={subjects} onChange={setDepartment} /></div>}
              </>
            )}
            <button type="button" disabled={!ready || busy} onClick={go} className="btn btn-primary mt-6">{busy ? 'One moment…' : 'Appoint'}</button>
          </>
        )}
      </div>
    </Sheet>
  );
};

/** Who helps, where, and with what. */
export const Admins: React.FC<SectionProps> = (props) => {
  const { me, say, onCount } = props;
  const list = useList(() => loadAdmins(me), say);
  const { prove, proof } = useProof();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<AdminPerson | null>(null);
  const [changing, setChanging] = useState<AdminPerson | null>(null);
  useEffect(() => onCount(0), [onCount]);
  const people = list.data || [];
  const edit = me.role !== 'UNIVERSITY_ADMIN';

  const saveWork = async () => {
    try {
      await prove();
      await setWork(me, changing!, changing!.can);
      say('Saved.');
      setChanging(null);
      void list.again();
    } catch (error) { say(why(error), true); }
  };
  return (
    <>
      <Title title={edit ? 'Administrators' : 'Department admins'} text={edit ? 'You decide about everyone in this list. A change counts at once, also when they have the panel open.' : 'The people who look after the departments of your university.'} onAgain={list.again}>
        {edit && <button type="button" onClick={() => setAdding(true)} className="btn btn-join"><Plus className="w-4 h-4" /> Add</button>}
      </Title>
      {!list.data ? <Loading /> : people.length === 0 ? <Nothing>{edit ? 'Nobody yet. Add someone you trust, and start with one kind of work.' : 'No department has its own admin yet, so you can edit them all.'}</Nothing> : KINDS.map(({ role }) => {
        const group = people.filter((p) => p.role === role);
        return group.length > 0 && (
          <section key={role} className="mt-8">
            <h2 className="text-lg font-bold">{ROLE_NAMES[role]}s ({group.length})</h2>
            <ul className="admin-list mt-3">
              {group.map((p) => (
                <li key={p.userId} className="admin-person flex-wrap">
                  <Face name={p.name} className="w-12 h-12 text-base" />
                  <span className="min-w-0 flex-1 basis-52">
                    <b className="block truncate">{p.name}</b>
                    <span className="block text-sm text-slate-500">{role === 'CO_ADMIN' ? WORKS.filter((w) => p.can[w.id as Work]).map((w) => w.name).join(', ') || 'No work yet' : [p.department, p.university].filter(Boolean).join(', ')}</span>
                    <span className="block text-sm text-slate-500 truncate">{p.email}</span>
                  </span>
                  {edit && <span className="flex gap-2">{role === 'CO_ADMIN' && me.role === 'SUPER_ADMIN' && <button type="button" onClick={() => setChanging(p)} className="btn btn-secondary">Change work</button>}<button type="button" onClick={() => setRemoving(p)} className="btn btn-secondary">Remove</button></span>}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {adding && <Appoint {...props} prove={prove} taken={people.map((p) => p.userId)} onDone={list.again} onClose={() => setAdding(false)} />}
      {removing && <Ask title={`Remove ${removing.name}?`} text="They lose every power at once. Their own account and profile stay." yes="Remove" danger say={say} onClose={() => setRemoving(null)} onYes={async () => { await prove(); await dismiss(me, removing); say('Removed.'); void list.again(); }} />}
      {changing && (
        <Sheet title={changing.name} onClose={() => setChanging(null)}>
          <div className="p-5 sm:p-6 pt-2 sm:pt-2"><WorkList can={changing.can} onChange={(can) => setChanging({ ...changing, can })} /><button type="button" onClick={saveWork} className="btn btn-primary mt-5">Save</button></div>
        </Sheet>
      )}
      {proof}
    </>
  );
};
