import React, { useMemo, useState } from 'react';
import { BadgeCheck, Ban, Search, Trash2, Undo2 } from 'lucide-react';
import { Sheet } from '../components/community/Sheet';
import { Face } from '../components/Face';
import { getUniversityInfo } from '../data/universityInfo';
import { deleteMember, findByEmail, loadCounts, loadMembers, PAGE, setBadge, setBanned, type Member } from './store';
import { Ask, Loading, Nothing, Title, useList, when, why, type SectionProps } from './parts';

const SHOW = [['all', 'Everyone'], ['Alumni', 'Graduates'], ['Student', 'Students'], ['banned', 'Banned']] as const;
const REASONS = ['False information', 'Pretends to be someone else', 'Scam or asks for money', 'Harasses others', 'Illegal activity'];
const short = (name?: string) => getUniversityInfo(name)?.short || name || 'no university yet';

export const Members: React.FC<SectionProps> = ({ me, say }) => {
  const counts = useList(loadCounts, say);
  const list = useList(loadMembers, say);
  const [more, setMore] = useState(true);
  const [show, setShow] = useState<(typeof SHOW)[number][0]>('all');
  const [words, setWords] = useState('');
  const [open, setOpen] = useState<Member | null>(null);
  const [asking, setAsking] = useState<'ban' | 'unban' | 'delete' | null>(null);
  const people = list.data || [];

  const found = useMemo(() => {
    const q = words.trim().toLowerCase();
    return people.filter((p) => (show === 'all' || (show === 'banned' ? p.status === 'SUSPENDED' : p.profileType === show))
      && (!q || [p.name, p.email, p.university, short(p.university), p.department, p.graduationYear].join(' ').toLowerCase().includes(q)));
  }, [people, show, words]);

  const places = useMemo(() => {
    const byPlace = new Map<string, number>();
    people.forEach((p) => p.university && byPlace.set(short(p.university), (byPlace.get(short(p.university)) || 0) + 1));
    return [...byPlace].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [people]);

  const again = () => { void list.again(); void counts.again(); setMore(true); };
  const change = (uid: string, part: Partial<Member> | null) => {
    list.setData(people.flatMap((p) => (p.uid !== uid ? [p] : part ? [{ ...p, ...part }] : [])));
    void counts.again();
  };
  const loadMore = async () => {
    try {
      const next = await loadMembers(people[people.length - 1].createdAt);
      setMore(next.length === PAGE);
      list.setData([...people, ...next.filter((n) => !people.some((p) => p.uid === n.uid))]);
    } catch (error) { say(why(error), true); }
  };
  const byEmail = async () => {
    try {
      const person = await findByEmail(words);
      if (person) setOpen(person); else say('Nobody has an account with this address.', true);
    } catch (error) { say(why(error), true); }
  };
  const badge = async (person: Member) => {
    try {
      await setBadge(me, person, !person.isVerifiedAlumni);
      change(person.uid, { isVerifiedAlumni: !person.isVerifiedAlumni });
      setOpen({ ...person, isVerifiedAlumni: !person.isVerifiedAlumni });
      say(person.isVerifiedAlumni ? 'The badge is gone.' : 'The badge is on their profile.');
    } catch (error) { say(why(error), true); }
  };

  const banned = open?.status === 'SUSPENDED';
  const closed = open && (open.uid === me.userId || open.role === 'SUPER_ADMIN');
  return (
    <>
      <Title title="Members" text="Everyone with an account. You can close an account or give the badge. What people wrote, their password and their messages stay out of reach." onAgain={again} />
      {counts.data && (
        <ul className="admin-figures">
          {([['members', counts.data.members], ['graduates', counts.data.graduates], ['students', counts.data.students], ['new this week', counts.data.thisWeek], ['banned', counts.data.banned]] as const).map(([name, value]) => <li key={name}><b className="display">{value}</b><span>{name}</span></li>)}
        </ul>
      )}
      {places.length > 0 && (
        <div className="admin-places" aria-label="Members by university">
          {places.map(([name, count]) => <button key={name} type="button" onClick={() => setWords(words === name ? '' : name)} aria-pressed={words === name} className="editor-chip">{name} <b>{count}</b></button>)}
        </div>
      )}
      <div className="mt-6 flex flex-col lg:flex-row gap-3">
        <label className="relative flex-1">
          <span className="sr-only">Search members</span>
          <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input value={words} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && words.includes('@') && void byEmail()} placeholder="Name, email, university or year" className="account-input account-input-icon text-base" />
        </label>
        <div className="segmented" role="group" aria-label="Show">{SHOW.map(([id, name]) => <button key={id} type="button" aria-pressed={show === id} onClick={() => setShow(id)}>{name}</button>)}</div>
      </div>
      {!list.data ? <Loading /> : found.length === 0 ? <Nothing>Nobody here matches. {words.includes('@') && <button type="button" onClick={byEmail} className="link-more">Look up this address</button>}</Nothing> : (
        <ul className="admin-list mt-4">
          {found.map((p) => (
            <li key={p.uid}>
              <button type="button" onClick={() => setOpen(p)} className="admin-person">
                <Face name={p.name} photo={p.photoUrl} className="w-12 h-12 text-base" />
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-bold truncate">{p.name} {p.isVerifiedAlumni && <BadgeCheck className="inline w-4 h-4 text-emerald-600" aria-label="verified" />}</span>
                  <span className="block text-sm text-slate-500 truncate">{[p.profileType === 'Alumni' ? 'Graduate' : p.profileType, short(p.university), p.department, p.profileType === 'Alumni' && p.graduationYear].filter(Boolean).join(', ')}</span>
                </span>
                {p.status === 'SUSPENDED' ? <span className="admin-tag is-bad">Banned</span> : <span className="hidden sm:block text-sm text-slate-500">{when(p.createdAt)}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {list.data && more && people.length >= PAGE && <button type="button" onClick={loadMore} className="btn btn-secondary mt-4">Load more</button>}

      {open && !asking && (
        <Sheet title={open.name} onClose={() => setOpen(null)}>
          <div className="p-5 sm:p-6 pt-2 sm:pt-2">
            <dl className="admin-facts">
              {([['Email', open.email], ['Is', open.profileType === 'Alumni' ? `Graduate, ${open.graduationYear || 'year not given'}` : open.profileType], ['University', open.university], ['Department', open.department], ['Student ID', open.studentId], ['Work', [open.jobRole, open.company].filter(Boolean).join(', ')], ['Joined', when(open.createdAt)], ['Banned', banned && [when(open.bannedAt), open.bannedBy && `by ${open.bannedBy}`, open.banReason].filter(Boolean).join(', ')]] as const)
                .filter(([, value]) => value).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
            </dl>
            <div className="mt-5 flex flex-wrap gap-2.5">
              {open.university && <a href={`/alumni/view?id=${encodeURIComponent(open.uid)}`} target="_blank" rel="noopener" className="btn btn-secondary">See profile</a>}
              {open.profileType === 'Alumni' && !banned && !closed && <button type="button" onClick={() => badge(open)} className="btn btn-secondary"><BadgeCheck className="w-4 h-4" /> {open.isVerifiedAlumni ? 'Take the badge away' : 'Give the badge'}</button>}
              {!closed && (banned
                ? <button type="button" onClick={() => setAsking('unban')} className="btn btn-primary"><Undo2 className="w-4 h-4" /> Let them back in</button>
                : <button type="button" onClick={() => setAsking('ban')} className="btn btn-danger"><Ban className="w-4 h-4" /> Ban</button>)}
              {!closed && me.role === 'SUPER_ADMIN' && <button type="button" onClick={() => setAsking('delete')} className="btn btn-secondary"><Trash2 className="w-4 h-4" /> Delete data</button>}
            </div>
          </div>
        </Sheet>
      )}
      {open && asking === 'ban' && (
        <Ask title={`Ban ${open.name}?`} text="They cannot sign in, write or be found until you let them back in. They see the reason you write here. Administrators have to be removed from Administrators first." reason="Why" mustSay suggestions={REASONS} yes="Ban" danger say={say} onClose={() => { setAsking(null); setOpen(null); }}
          onYes={async (reason) => { await setBanned(me, open, true, reason); change(open.uid, { status: 'SUSPENDED', banReason: reason, bannedBy: me.name, bannedAt: new Date().toISOString() }); say(`${open.name} is banned.`); }} />
      )}
      {open && asking === 'unban' && (
        <Ask title={`Let ${open.name} back in?`} text="Their account and profile return as they were." yes="Let them back in" say={say} onClose={() => { setAsking(null); setOpen(null); }}
          onYes={async () => { await setBanned(me, open, false); change(open.uid, { status: 'APPROVED', banReason: undefined }); say(`${open.name} is back.`); }} />
      )}
      {open && asking === 'delete' && (
        <Ask title={`Delete ${open.name}'s data?`} text="Their account page and profile are gone for good. They could sign up again with the same address, so ban someone you want to keep out." yes="Delete for good" danger say={say} onClose={() => { setAsking(null); setOpen(null); }}
          onYes={async () => { await deleteMember(me, open); change(open.uid, null); say('Deleted.'); }} />
      )}
    </>
  );
};
