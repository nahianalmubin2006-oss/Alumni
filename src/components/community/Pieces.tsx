import React, { useEffect, useMemo, useState } from 'react';
import { Ban, Check, CircleCheck, Ellipsis, Flag, Share2, Trash2, Undo2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { addAnswer, closeEntry, loadAnswers, removeAnswer, removeEntry, report } from '../../community/store';
import type { Answer, Entry } from '../../community/types';
import { getUniversityInfo } from '../../data/universityInfo';
import { Face } from '../Face';
import { timeAgo } from '../NewsCard';
import { Sheet } from './Sheet';

export type Navigate = (page: string, params?: Record<string, string>) => void;
export const shortName = (name?: string) => getUniversityInfo(name)?.short || name || '';

/** Graduates by account, for their photos and the way to their profile. */
export function useFaces() {
  const { alumni } = useData();
  return useMemo(() => new Map(alumni.filter((a) => a.userId && a.status === 'APPROVED').map((a) => [a.userId!, a])), [alumni]);
}

export const By: React.FC<{ entry: { authorId: string; authorName: string; authorUniversity: string; authorYear: string; createdAt: string }; onNavigate: Navigate; small?: boolean }> = ({ entry, onNavigate, small }) => {
  const person = useFaces().get(entry.authorId);
  const inside = (
    <>
      <Face name={entry.authorName} photo={person?.photoUrl} className={small ? 'w-9 h-9 text-sm' : 'w-11 h-11 text-base'} />
      <span className="min-w-0">
        <span className="block text-base font-bold navy leading-tight truncate">{entry.authorName}</span>
        <span className="block text-sm text-slate-500 truncate">{[[shortName(entry.authorUniversity), entry.authorYear].filter(Boolean).join(' '), timeAgo(entry.createdAt)].filter(Boolean).join(', ')}</span>
      </span>
    </>
  );
  return person
    ? <button type="button" onClick={() => onNavigate('alumniProfile', { id: person.id, name: person.name })} className="by is-open">{inside}</button>
    : <span className="by">{inside}</span>;
};

export const ShareButton: React.FC<{ entry: Entry; words: string; className?: string }> = ({ entry, words, className = 'btn btn-secondary' }) => {
  const [done, setDone] = useState(false);
  const share = async () => {
    const url = `${window.location.origin}/${entry.kind}?id=${entry.id}`;
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) await navigator.share({ title: entry.title, text: words, url });
      else {
        await navigator.clipboard.writeText(`${words}\n${url}`);
        setDone(true);
        window.setTimeout(() => setDone(false), 2000);
      }
    } catch { /* closing the share window is not a mistake */ }
  };
  return <button type="button" onClick={share} className={className}>{done ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />} <span aria-live="polite">{done ? 'Copied' : 'Share'}</span></button>;
};

const ReportSheet: React.FC<{ entry: Entry; answer?: Answer; onClose: () => void }> = ({ entry, answer, onClose }) => {
  const { currentUser } = useAuth();
  const [reason, setReason] = useState('');
  const [state, setState] = useState<'' | 'busy' | 'sent' | 'failed'>('');
  const send = () => {
    setState('busy');
    report(entry, currentUser!.uid, reason, answer).then(() => setState('sent'), () => setState('failed'));
  };
  return (
    <Sheet title={state === 'sent' ? 'Thank you' : 'What is wrong with it?'} onClose={onClose}>
      <div className="p-5 sm:p-6 pt-2 sm:pt-2">
        {state === 'sent' ? <p className="text-base text-slate-600">We will look at it. The writer does not see who reported it.</p> : (
          <>
            <div className="flex flex-wrap gap-2">{['Asks for money', 'Not true', 'Rude or hurtful', 'Shows me without asking'].map((one) => <button key={one} type="button" aria-pressed={reason === one} onClick={() => setReason(one)} className="editor-chip">{one}</button>)}</div>
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={400} aria-label="In your own words" placeholder="Or in your own words" className="account-input text-base mt-4" />
            {state === 'failed' && <p role="alert" className="mt-3 text-base font-semibold text-rose-700">That could not be sent. Try again.</p>}
            <button type="button" disabled={!reason.trim() || state === 'busy'} onClick={send} className="btn btn-primary mt-4">Report it</button>
          </>
        )}
      </div>
    </Sheet>
  );
};

/** The quiet menu in the corner: remove, close or report. */
export const Menu: React.FC<{ entry: Entry; answer?: Answer; onGone: () => void; onChanged?: (entry: Entry) => void }> = ({ entry, answer, onGone, onChanged }) => {
  const { currentUser, isSuperAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = () => { setOpen(false); setSure(false); };
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [open]);
  if (!currentUser) return null;
  const mine = (answer || entry).authorId === currentUser.uid;
  const gone = () => (answer ? removeAnswer(entry, answer) : removeEntry(entry)).then(onGone, () => setFailed(true));
  return (
    <span className="entry-menu">
      <button type="button" aria-label="More" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open); }} className="entry-menu-dot"><Ellipsis className="w-5 h-5" /></button>
      {open && (
        <span className="entry-menu-list" onClick={(e) => e.stopPropagation()}>
          {mine && !answer && entry.kind === 'jobs' && <button type="button" onClick={() => closeEntry(entry, !entry.closed).then(() => { onChanged?.({ ...entry, closed: !entry.closed }); setOpen(false); }, () => setFailed(true))}>{entry.closed ? <><Undo2 /> Open it again</> : <><CircleCheck /> It has been filled</>}</button>}
          {mine && !answer && entry.kind === 'events' && <button type="button" onClick={() => closeEntry(entry, !entry.closed).then(() => { onChanged?.({ ...entry, closed: !entry.closed }); setOpen(false); }, () => setFailed(true))}>{entry.closed ? <><Undo2 /> It is happening after all</> : <><Ban /> Call it off</>}</button>}
          {(mine || isSuperAdmin) && (sure ? <button type="button" onClick={gone} className="is-danger is-sure"><Trash2 /> Yes, remove it</button> : <button type="button" onClick={() => setSure(true)} className="is-danger"><Trash2 /> Remove</button>)}
          {!mine && <button type="button" onClick={() => { setReporting(true); setOpen(false); }}><Flag /> Report</button>}
          {failed && <span role="alert" className="block px-4 py-2 text-sm text-rose-700">That did not work. Try again.</span>}
        </span>
      )}
      {reporting && <ReportSheet entry={entry} answer={answer} onClose={() => setReporting(false)} />}
    </span>
  );
};

/** What people wrote underneath. Loaded only when someone opens it. */
export const Answers: React.FC<{ entry: Entry; pass: () => Promise<boolean>; onNavigate: Navigate; prompt: string; onAnswered: (uid: string) => void }> = ({ entry, pass, onNavigate, prompt, onAnswered }) => {
  const { userProfile } = useAuth();
  const [answers, setAnswers] = useState<Answer[] | null>(null);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let left = false;
    loadAnswers(entry).then((list) => !left && setAnswers(list), () => !left && setProblem('The answers could not be loaded.'));
    return () => { left = true; };
  }, [entry.id]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!text.trim() || !(await pass()) || !userProfile) return;
    setBusy(true);
    setProblem('');
    try {
      const answer = await addAnswer(entry, text, userProfile);
      setAnswers((now) => [...(now || []), answer]);
      setText('');
      onAnswered(userProfile.uid);
    } catch {
      setProblem('That could not be sent. Check your connection and try again.');
    }
    setBusy(false);
  };
  return (
    <div className="answers">
      {answers === null && !problem && <div className="h-12 rounded-2xl bg-slate-100 animate-pulse" />}
      <ul className="space-y-4">
        {answers?.map((answer) => (
          <li key={answer.id} className="answer">
            <div className="flex items-start justify-between gap-2"><By entry={answer} onNavigate={onNavigate} small /><Menu entry={entry} answer={answer} onGone={() => setAnswers((now) => now!.filter((one) => one.id !== answer.id))} /></div>
            <p>{answer.text}</p>
          </li>
        ))}
      </ul>
      <form onSubmit={send} className="answer-form">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={text ? 3 : 2} maxLength={3000} aria-label={prompt} placeholder={prompt} className="account-input text-base" />
        <button type="submit" disabled={busy || !text.trim()} className="btn btn-primary">{busy ? 'Sending…' : 'Send'}</button>
      </form>
      {problem && <p role="alert" className="mt-2 text-base font-semibold text-rose-700">{problem}</p>}
    </div>
  );
};
