import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import type { ProfileClaimRequest } from '../types';
import { Sheet } from './community/Sheet';
import { useGate } from './community/useGate';

type Navigate = (page: string, params?: Record<string, string>) => void;
export interface ClaimTarget { id: string; name: string; university: string; department: string; graduationYear: string }

const ClaimForm: React.FC<{ target: ClaimTarget; onClose: () => void }> = ({ target, onClose }) => {
  const { submitProfileClaim } = useData();
  const [notes, setNotes] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [contact, setContact] = useState('');
  const [state, setState] = useState<'' | 'busy' | 'sent'>('');
  const [problem, setProblem] = useState('');
  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    setState('busy');
    setProblem('');
    try {
      await submitProfileClaim({ targetAlumniId: target.id, targetName: target.name, university: target.university, department: target.department, graduationYear: target.graduationYear, notes, proofUrl, contact });
      setState('sent');
    } catch (error) {
      setState('');
      setProblem((error as { code?: string })?.code === 'permission-denied' ? 'That could not be sent. Perhaps this profile already belongs to someone.' : (error as Error).message);
    }
  };
  return (
    <Sheet title={state === 'sent' ? 'We have your request' : `Are you ${target.name}?`} onClose={onClose}>
      {state === 'sent' ? (
        <div className="p-5 sm:p-6 pt-2 sm:pt-2"><p className="text-base text-slate-600">A person reads it, and may ask you something first. You find the answer on your account page.</p><button type="button" onClick={onClose} className="btn btn-primary mt-5">Good</button></div>
      ) : (
        <form onSubmit={send} className="p-5 sm:p-6 pt-2 sm:pt-2 admin-scroll">
          <p className="text-base text-slate-600">Then this profile should be yours. Help us be sure that it is you, and you can change everything on it.</p>
          <label className="block mt-4"><span className="block text-base font-semibold mb-1.5">How can we tell that it is you?</span><textarea required minLength={20} maxLength={2000} rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="For example your session, where you work now, or who at the department knows you" className="account-input text-base" /></label>
          <label className="block mt-4"><span className="block text-base font-semibold mb-1.5">A page that shows you</span><input value={proofUrl} onChange={(e) => setProofUrl(e.target.value)} maxLength={500} placeholder="LinkedIn, a university or an office page" className="account-input text-base" /></label>
          <label className="block mt-4"><span className="block text-base font-semibold mb-1.5">Another way to reach you</span><input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={200} placeholder="A phone number or an office email, if you like" className="account-input text-base" /><span className="block mt-1 text-sm text-slate-500">Only the administrators who check requests see this.</span></label>
          {problem && <p role="alert" className="mt-3 text-base font-semibold text-rose-700">{problem}</p>}
          <button type="submit" disabled={state === 'busy'} className="btn btn-primary mt-5">{state === 'busy' ? 'Sending…' : 'Ask for this profile'}</button>
        </form>
      )}
    </Sheet>
  );
};

/** The way for someone to get the profile that was opened for them. */
export const ClaimButton: React.FC<{ target: ClaimTarget; onNavigate: Navigate; className?: string; from?: { page: string; id?: string } }> = ({ target, onNavigate, className = 'btn btn-primary', from = { page: 'alumniProfile', id: target.id } }) => {
  const { currentUser } = useAuth();
  const { profileClaims } = useData();
  const { pass, gate } = useGate(onNavigate, from.page, from.id);
  const [open, setOpen] = useState(false);
  const mine = profileClaims.find((claim) => claim.targetAlumniId === target.id && claim.requesterId === currentUser?.uid);
  if (mine && mine.status !== 'REJECTED' && !open) return <button type="button" onClick={() => onNavigate('account')} className={className}>You asked for this profile</button>;
  return (
    <>
      <button type="button" onClick={async () => (await pass()) && setOpen(true)} className={className}>This is me</button>
      {gate}
      {open && <ClaimForm target={target} onClose={() => setOpen(false)} />}
    </>
  );
};

const WORDS: Record<ProfileClaimRequest['status'], string> = { PENDING: 'We are looking at it.', NEEDS_INFO: 'We have a question for you.', APPROVED: 'It is yours.', REJECTED: 'We could not hand it over.' };

/** On the account page: what became of someone's request, and the place to answer. */
export const MyClaims: React.FC = () => {
  const { currentUser } = useAuth();
  const { profileClaims, answerClaim } = useData();
  const [answer, setAnswer] = useState('');
  const [problem, setProblem] = useState('');
  const mine = profileClaims.filter((claim) => claim.requesterId === currentUser?.uid);
  if (mine.length === 0) return null;
  return (
    <section className="card p-5 sm:p-6" aria-label="Profiles you asked for">
      <ul className="space-y-5">
        {mine.map((claim) => (
          <li key={claim.id}>
            <p className="display text-xl font-bold">{claim.targetName}</p>
            <p className="text-base text-slate-600">{WORDS[claim.status]} {claim.status === 'REJECTED' && claim.reviewerComment}</p>
            {claim.status === 'NEEDS_INFO' && (
              <form className="mt-3" onSubmit={(e) => { e.preventDefault(); setProblem(''); answerClaim(claim.id, answer).then(() => setAnswer(''), () => setProblem('That could not be sent. Try again.')); }}>
                <label><span className="block text-base font-semibold mb-1.5">{claim.question}</span><textarea required maxLength={2000} rows={3} value={answer} onChange={(e) => setAnswer(e.target.value)} className="account-input text-base" /></label>
                {problem && <p role="alert" className="mt-2 text-base font-semibold text-rose-700">{problem}</p>}
                <button type="submit" className="btn btn-primary mt-3">Answer</button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
