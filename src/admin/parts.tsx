import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup } from 'firebase/auth';
import { RefreshCw } from 'lucide-react';
import { Sheet } from '../components/community/Sheet';
import { auth, googleProvider } from '../firebase';
import type { AdminPerson } from './powers';

export interface SectionProps {
  me: AdminPerson;
  say: (text: string, bad?: boolean) => void;
  /** How much is waiting in this section, for the number beside its name. */
  onCount: (count: number) => void;
}

/** What went wrong, in words that say what to do. */
export function why(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  if (code === 'permission-denied') return 'You may not do this, or it has changed in the meantime. Load the page again.';
  if (code === 'unavailable') return 'There is no connection. Try again in a moment.';
  return (error as Error)?.message || 'That did not work. Try again.';
}

/** Loads a list, and again on demand. */
export function useList<T>(load: () => Promise<T>, say: SectionProps['say']) {
  const [data, setData] = useState<T | null>(null);
  const latest = useRef(load);
  latest.current = load;
  const again = useCallback(() => latest.current().then(setData, (error) => say(why(error), true)), [say]);
  useEffect(() => { void again(); }, [again]);
  return { data, setData, again };
}

export const Title: React.FC<{ title: string; text: string; onAgain?: () => void; children?: React.ReactNode }> = ({ title, text, onAgain, children }) => (
  <div className="flex flex-wrap items-start justify-between gap-4">
    <div>
      <h1 className="display text-3xl sm:text-4xl font-extrabold leading-tight">{title}</h1>
      <p className="mt-1 text-base text-slate-600 max-w-2xl">{text}</p>
    </div>
    <div className="flex gap-2">
      {children}
      {onAgain && <button type="button" onClick={onAgain} aria-label="Load again" className="btn btn-secondary"><RefreshCw className="w-4 h-4" /></button>}
    </div>
  </div>
);

export const Nothing: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="admin-nothing">{children}</p>;
export const Loading = () => <div className="mt-6 h-40 rounded-3xl bg-slate-100 animate-pulse" role="status" aria-label="Loading" />;
export const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({ label, hint, children }) => (
  <label className="block mt-4"><span className="block text-base font-semibold mb-1.5">{label}</span>{children}{hint && <span className="block mt-1 text-sm text-slate-500">{hint}</span>}</label>
);

/** A question before something that cannot be taken back lightly, with room for the reason. */
export const Ask: React.FC<{ title: string; text: string; reason?: string; mustSay?: boolean; suggestions?: string[]; yes: string; danger?: boolean; onYes: (reason: string) => Promise<unknown>; onClose: () => void; say: SectionProps['say'] }> = ({ title, text, reason, mustSay, suggestions, yes, danger, onYes, onClose, say }) => {
  const [words, setWords] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await onYes(words); onClose(); } catch (error) { say(why(error), true); setBusy(false); }
  };
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="p-5 sm:p-6 pt-2 sm:pt-2">
        <p className="text-base text-slate-600">{text}</p>
        {suggestions && <div className="mt-4 flex flex-wrap gap-2">{suggestions.map((one) => <button key={one} type="button" aria-pressed={words === one} onClick={() => setWords(one)} className="editor-chip">{one}</button>)}</div>}
        {reason && <Field label={reason}><textarea value={words} onChange={(e) => setWords(e.target.value)} maxLength={500} rows={3} className="account-input text-base" /></Field>}
        <div className="mt-5 flex flex-wrap gap-2.5">
          <button type="button" disabled={busy || (mustSay && words.trim().length < 3)} onClick={go} className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}>{busy ? 'One moment…' : yes}</button>
          <button type="button" onClick={onClose} className="btn btn-secondary">Cancel</button>
        </div>
      </div>
    </Sheet>
  );
};

const FRESH = 25 * 60 * 1000;

/**
 * Appointing administrators asks for a sign-in from the last half hour; the Firestore rules insist on it.
 * Call prove() first: it resolves when the person has just shown who they are, and rejects when they stop.
 */
export function useProof() {
  const [waiting, setWaiting] = useState<{ done: () => void; stop: (error: Error) => void } | null>(null);
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState('');
  const prove = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) throw new Error('Sign in again.');
    const { authTime } = await user.getIdTokenResult();
    if (Date.now() - new Date(authTime).getTime() < FRESH) return;
    await new Promise<void>((done, stop) => setWaiting({ done, stop }));
  }, []);
  const finish = async (work: () => Promise<unknown>) => {
    setProblem('');
    try {
      await work();
      await auth.currentUser!.getIdToken(true);
      waiting!.done();
      setWaiting(null);
      setPassword('');
    } catch {
      setProblem('That did not match this account. Try again.');
    }
  };
  const close = () => { waiting?.stop(new Error('Nothing was changed.')); setWaiting(null); setPassword(''); setProblem(''); };
  const has = (id: string) => auth.currentUser?.providerData.some((provider) => provider.providerId === id);
  const proof = waiting && (
    <Sheet title="Is it really you?" onClose={close}>
      <form className="p-5 sm:p-6 pt-2 sm:pt-2" onSubmit={(e) => { e.preventDefault(); void finish(() => reauthenticateWithCredential(auth.currentUser!, EmailAuthProvider.credential(auth.currentUser!.email!, password))); }}>
        <p className="text-base text-slate-600">You signed in a while ago. Changing administrators asks for it once more, in case someone else is at this computer.</p>
        {has('google.com') && <button type="button" onClick={() => finish(() => reauthenticateWithPopup(auth.currentUser!, googleProvider))} className="btn btn-primary mt-5">Continue with Google</button>}
        {has('password') && (
          <>
            <Field label="Your password"><input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="account-input text-base" /></Field>
            <button type="submit" className="btn btn-primary mt-4">Go on</button>
          </>
        )}
        <p role="alert" className="mt-3 text-base font-semibold text-rose-700 min-h-6">{problem}</p>
      </form>
    </Sheet>
  );
  return { prove, proof };
}

export const when = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
