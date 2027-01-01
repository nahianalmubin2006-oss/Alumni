import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Plus, Send, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { getUniversityInfo } from '../../data/universityInfo';
import { batchmates, inviteLink, inviteText, nextGoal, standing } from '../../member/belonging';
import { CountUp } from '../../motion/CountUp';
import { Face } from '../Face';

type Navigate = (page: string, params?: Record<string, string>) => void;

/** Writes the message for the member, who can change every word before sending it. */
const InviteDialog: React.FC<{ here: number; onClose: () => void }> = ({ here, onClose }) => {
  const { userProfile } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);
  const [language, setLanguage] = useState<'bn' | 'en'>('bn');
  const write = (to: 'bn' | 'en') => inviteText(userProfile!, here, inviteLink(userProfile!, window.location.origin), to);
  const [text, setText] = useState(() => write('bn'));
  const [copied, setCopied] = useState(false);
  useEffect(() => dialog.current?.showModal(), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      dialog.current?.querySelector('textarea')?.select();
    }
  };
  return (
    <dialog ref={dialog} aria-label="Invite a friend" className="search-list" onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="display text-2xl font-bold">Who is missing?</h2>
            <p className="mt-1 text-base text-slate-600">Think of one person. Change the words so they sound like you.</p>
          </div>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="w-11 h-11 shrink-0 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <div className="segmented mt-4" role="group" aria-label="Language of the message">
          {([['bn', 'বাংলা'], ['en', 'English']] as const).map(([code, name]) => (
            <button key={code} type="button" aria-pressed={language === code} onClick={() => { setLanguage(code); setText(write(code)); }}>{name}</button>
          ))}
        </div>
        <textarea aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} rows={6} className="account-input mt-3 text-base leading-relaxed" />
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="btn btn-join"><Send className="w-4 h-4" /> WhatsApp</a>
          <button type="button" onClick={copy} className="btn btn-secondary">{copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span></button>
        </div>
      </div>
    </dialog>
  );
};

/** The member's own batch as a row of seats. The empty ones are for people only they can bring. */
export const BatchSeats: React.FC<{ onNavigate: Navigate; className?: string; onMore?: () => void }> = ({ onNavigate, className = '', onMore }) => {
  const { userProfile } = useAuth();
  const { alumni } = useData();
  const [inviting, setInviting] = useState(false);
  if (!userProfile?.university || !userProfile.department) return null;

  const isAlumni = userProfile.profileType === 'Alumni';
  const year = isAlumni ? userProfile.graduationYear : '';
  const others = batchmates(alumni, userProfile.university, userProfile.department, year).filter((a) => a.userId !== userProfile.uid);
  const here = others.length + 1;
  const goal = nextGoal(here);
  const empty = Math.min(goal - here, 7);
  const short = getUniversityInfo(userProfile.university)?.short || userProfile.university;
  const group = year ? `Class of ${year}` : userProfile.department;
  const rank = standing(alumni, userProfile.university);
  const missing = goal - here;

  return (
    <section className={`seats ${className}`} aria-label="Your batch">
      <h2 className="display text-2xl sm:text-3xl font-bold leading-tight">{group}</h2>
      <p className="text-base opacity-80">{[year && userProfile.department, short].filter(Boolean).join(', ')}</p>

      <ul className="mt-5 flex flex-wrap gap-2.5">
        <li><Face key={userProfile.photoUrl || 'none'} name={userProfile.name} photo={userProfile.photoUrl} className="seat" /><span className="sr-only">You</span></li>
        {others.slice(0, 12).map((person) => (
          <li key={person.id}>
            <button type="button" onClick={() => onNavigate('alumniProfile', { id: person.id, name: person.name })} aria-label={person.name} title={person.name} className="block cursor-pointer">
              <Face name={person.name} photo={person.photoUrl} className="seat" />
            </button>
          </li>
        ))}
        {others.length > 12 && <li className="seat seat-more">+{others.length - 12}</li>}
        {Array.from({ length: empty }, (_, i) => (
          <li key={`empty-${i}`}>
            <button type="button" onClick={() => setInviting(true)} aria-label="Invite someone to this seat" className="seat seat-empty" style={{ animationDelay: `${i * 0.25}s` }}><Plus className="w-5 h-5" /></button>
          </li>
        ))}
      </ul>

      <p className="mt-5 text-lg font-semibold">
        <CountUp value={here} /> {here === 1 ? 'of you is here' : 'of you are here'}. {missing === 1 ? 'One more makes' : `${missing} more make`} {goal}.
      </p>
      {rank.next && (
        <p className="mt-1 text-base opacity-85">{short} needs {rank.next.gap} more to draw level with {rank.next.name}.</p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button type="button" onClick={() => setInviting(true)} className="btn seats-invite"><Send className="w-4 h-4" /> Fill a seat</button>
        {onMore && <button type="button" onClick={onMore} className="builder-skip">Your batch</button>}
      </div>
      {inviting && <InviteDialog here={here} onClose={() => setInviting(false)} />}
    </section>
  );
};
