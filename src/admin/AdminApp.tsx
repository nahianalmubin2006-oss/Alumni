import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BadgeCheck, Building2, Contact, CreditCard, ExternalLink, Handshake, History, Lightbulb, LogOut, MessagesSquare, Settings2, ShieldCheck, Sun, Users } from 'lucide-react';
import { LogoMark } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { googleTrouble, passwordTrouble } from '../utils/loginHelp';
import { Admins } from './Admins';
import { Cards } from './Cards';
import { Campus, Suggestions } from './Campus';
import { Badges, Claims } from './Claims';
import { Community } from './Community';
import { Members } from './Members';
import { isStaff, ROLE_NAMES, type AdminPerson } from './powers';
import { Field, Title, type SectionProps } from './parts';
import { Profiles } from './Profiles';
import { Log, Settings } from './Site';
import { useAdminPerson } from './useAdminPerson';

interface AdminAppProps { onNavigate: (page: string, params?: Record<string, string>) => void }
interface Section { id: string; name: string; icon: React.ReactNode; text: string; show: (me: AdminPerson) => boolean; View: React.FC<SectionProps>; /** Something can wait here, so it is looked at on arrival. */ queue?: boolean }

const scoped = (me: AdminPerson) => me.role === 'UNIVERSITY_ADMIN' || me.role === 'DEPARTMENT_ADMIN';
const SECTIONS: Section[] = [
  { id: 'claims', name: 'Profile handovers', icon: <Handshake />, text: 'Graduates who ask for their profile', show: (me) => isStaff(me, 'claims'), View: Claims, queue: true },
  { id: 'community', name: 'Community', icon: <MessagesSquare />, text: 'Events, jobs and reports', show: (me) => isStaff(me, 'community'), View: Community, queue: true },
  { id: 'suggestions', name: 'Suggestions', icon: <Lightbulb />, text: 'What members know about their campus', show: (me) => isStaff(me, 'content') || scoped(me), View: Suggestions, queue: true },
  { id: 'badges', name: 'Badge requests', icon: <BadgeCheck />, text: 'Proof for the verified badge', show: (me) => isStaff(me, 'members'), View: Badges, queue: true },
  { id: 'members', name: 'Members', icon: <Users />, text: 'Who is here, and who should not be', show: (me) => isStaff(me, 'members'), View: Members },
  { id: 'admins', name: 'Administrators', icon: <ShieldCheck />, text: 'Who helps, and with what', show: (me) => isStaff(me, 'admins') || me.role === 'UNIVERSITY_ADMIN', View: Admins },
  { id: 'campus', name: 'Campus pages', icon: <Building2 />, text: 'Universities, departments, batches', show: (me) => isStaff(me, 'content') || scoped(me), View: Campus },
  { id: 'profiles', name: 'Open profiles', icon: <Contact />, text: 'Opened for graduates without an account', show: (me) => isStaff(me, 'content') || scoped(me), View: Profiles },
  { id: 'cards', name: 'Card wishes', icon: <CreditCard />, text: 'Who would like a real card', show: (me) => isStaff(me, 'members'), View: Cards },
  { id: 'settings', name: 'Site settings', icon: <Settings2 />, text: 'For the whole site', show: (me) => me.role === 'SUPER_ADMIN', View: Settings },
  { id: 'log', name: 'What was done', icon: <History />, text: 'Every step, never changed', show: (me) => isStaff(me, 'admins'), View: Log },
];

const SignIn: React.FC<AdminAppProps & { refused?: string }> = ({ onNavigate, refused }) => {
  const { loginWithEmail, loginWithGoogle, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const go = (work: () => Promise<void>, way: 'google' | 'password') => {
    setBusy(true);
    setProblem('');
    work().catch((error) => {
      // A closed account says why in its own words.
      if (!(error as { code?: string })?.code) return setProblem((error as Error).message);
      const trouble = way === 'google' ? googleTrouble(error, navigator.userAgent) : passwordTrouble(error);
      setProblem(`${trouble.title}. ${trouble.text}`);
    }).finally(() => setBusy(false));
  };
  return (
    <main className="admin-door">
      <div className="admin-door-card">
        <LogoMark className="w-14 h-14" />
        <h1 className="display text-3xl font-extrabold mt-4">Admin panel</h1>
        {refused ? (
          <>
            <p className="mt-2 text-base">{refused}</p>
            <div className="mt-6 flex flex-wrap gap-2.5"><button type="button" onClick={() => void logout()} className="btn btn-primary">Use another account</button><button type="button" onClick={() => onNavigate('home')} className="btn btn-secondary">Back to the site</button></div>
          </>
        ) : (
          <>
            <p className="mt-2 text-base text-slate-600">Sign in with the account you use on AlumniSphere. What you can do here follows from it.</p>
            <button type="button" disabled={busy} onClick={() => go(() => loginWithGoogle(), 'google')} className="btn btn-primary w-full mt-6">Continue with Google</button>
            <form onSubmit={(e) => { e.preventDefault(); go(() => loginWithEmail(email, password), 'password'); }} className="mt-5 pt-1 border-t border-slate-200">
              <Field label="Email"><input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="account-input text-base" /></Field>
              <Field label="Password"><input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="account-input text-base" /></Field>
              <button type="submit" disabled={busy} className="btn btn-secondary w-full mt-5">{busy ? 'One moment…' : 'Sign in'}</button>
            </form>
            <p role="alert" className="mt-3 text-base font-semibold text-rose-700 min-h-6">{problem}</p>
            <button type="button" onClick={() => onNavigate('home')} className="link-more">Back to the site</button>
          </>
        )}
      </div>
    </main>
  );
};

const IDLE = 30 * 60 * 1000;

const Panel: React.FC<AdminAppProps & { me: AdminPerson }> = ({ me, onNavigate }) => {
  const { logout } = useAuth();
  const { alumni } = useData();
  const sections = useMemo(() => SECTIONS.filter((section) => section.show(me)), [me.role, JSON.stringify(me.can)]);
  const fromAddress = () => window.location.hash.slice(1);
  const [at, setAt] = useState(fromAddress);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const timer = useRef(0);
  const say = useCallback((text: string, bad?: boolean) => {
    setNote({ text, bad });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNote(null), bad ? 9000 : 4000);
  }, []);
  const counters = useMemo(() => Object.fromEntries(SECTIONS.map(({ id }) => [id, (count: number) => setCounts((old) => (old[id] === count ? old : { ...old, [id]: count }))])), []);

  useEffect(() => {
    const change = () => { setAt(fromAddress()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);

  // On a phone the names are in one long row. The one that is open stays in sight.
  const row = useRef<HTMLElement>(null);
  useEffect(() => { const open = row.current?.querySelector<HTMLElement>('[aria-current]'); if (open) row.current!.scrollTo({ left: open.offsetLeft - 60 }); }, [at]);

  // An open panel on a computer somebody left is the easiest way in, so it closes by itself.
  useEffect(() => {
    let last = Date.now();
    const alive = () => { last = Date.now(); };
    const names = ['pointerdown', 'keydown', 'scroll'];
    names.forEach((name) => window.addEventListener(name, alive, { passive: true }));
    const watch = window.setInterval(() => Date.now() - last > IDLE && void logout(), 30000);
    return () => { names.forEach((name) => window.removeEventListener(name, alive)); window.clearInterval(watch); };
  }, [logout]);

  const current = sections.find((section) => section.id === at);
  const waiting = Object.values(counts).reduce((sum, count) => sum + count, 0);
  const title = scoped(me) ? [me.department, me.university].filter(Boolean).join(', ') : ROLE_NAMES[me.role];
  const left = alumni.filter((a) => a.status === 'APPROVED').length;
  return (
    <div className="admin">
      <header className="admin-bar">
        <a href="#" className="flex items-center gap-2.5 min-w-0"><LogoMark className="w-9 h-9 logo-white" /><span className="min-w-0"><b className="block leading-tight truncate">{me.name}</b><span className="block text-sm opacity-80 truncate">{title}</span></span></a>
        <span className="flex gap-1.5"><button type="button" onClick={() => onNavigate('home')} aria-label="Open the site" className="admin-bar-button"><ExternalLink /><span>The site</span></button><button type="button" onClick={() => void logout()} aria-label="Log out" className="admin-bar-button"><LogOut /><span>Log out</span></button></span>
      </header>
      <nav ref={row} className="admin-nav" aria-label="Admin panel">
        <a href="#" aria-current={!current ? 'page' : undefined}><Sun /> Today</a>
        {sections.map((section) => <a key={section.id} href={`#${section.id}`} aria-current={current?.id === section.id ? 'page' : undefined}>{section.icon} {section.name}{counts[section.id] > 0 && <b>{counts[section.id]}</b>}</a>)}
      </nav>
      <main className="admin-main">
        {!current && (
          <>
            <Title title={`Hello, ${me.name.split(' ')[0]}`} text={waiting > 0 ? `${waiting} ${waiting === 1 ? 'thing is' : 'things are'} waiting for you.` : 'Nothing is waiting for you right now.'} />
            <ul className="admin-tiles">
              {sections.map((section) => (
                <li key={section.id}><a href={`#${section.id}`} className={`admin-tile ${counts[section.id] > 0 ? 'is-waiting' : ''}`}>{section.icon}<span><b className="display">{section.name}</b><span>{section.text}</span></span>{counts[section.id] > 0 ? <strong>{counts[section.id]}</strong> : <ArrowRight className="w-5 h-5 opacity-60" />}</a></li>
              ))}
            </ul>
            {!scoped(me) && <p className="mt-6 text-base text-slate-600">{left} graduates can be found on the site today, with and without an account.</p>}
            {sections.length === 0 && <p className="mt-6 text-base">You have no work yet. Ask the owner of the site to give you some.</p>}
          </>
        )}
        {/* What can wait is looked at once on arrival, so that its number is right before it is opened. */}
        {sections.map((section) => (section.queue || current?.id === section.id) && <div key={section.id} hidden={current?.id !== section.id}><section.View me={me} say={say} onCount={counters[section.id]} /></div>)}
      </main>
      {note && <p role={note.bad ? 'alert' : 'status'} className={`admin-note ${note.bad ? 'is-bad' : ''}`}>{note.text}</p>}
    </div>
  );
};

/** One panel for all four kinds of administrator. The Firestore rules check every step again. */
export const AdminApp: React.FC<AdminAppProps> = ({ onNavigate }) => {
  const { currentUser } = useAuth();
  const me = useAdminPerson();
  if (me === undefined) return <main className="admin-door"><p role="status" className="text-white text-lg">One moment…</p></main>;
  if (me) return <Panel key={`${me.userId}-${me.role}`} me={me} onNavigate={onNavigate} />;
  if (!currentUser) return <SignIn onNavigate={onNavigate} />;
  return <SignIn onNavigate={onNavigate} refused={currentUser.emailVerified ? `${currentUser.email} is not an administrator.` : `Confirm ${currentUser.email} first: open the link in the email we sent you. Or sign in with Google.`} />;
};
