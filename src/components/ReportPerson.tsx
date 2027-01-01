import React, { useState } from 'react';
import { Flag } from 'lucide-react';
import { reportPerson } from '../community/store';
import { useAuth } from '../context/AuthContext';
import { Sheet } from './community/Sheet';

/** Lets members say that a profile is not right. Only the administrators see who wrote it. */
export const ReportPerson: React.FC<{ person: { id: string; name: string } }> = ({ person }) => {
  const { currentUser, userProfile } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [state, setState] = useState<'' | 'busy' | 'sent' | 'failed'>('');
  if (!currentUser || !userProfile) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-6 inline-flex items-center gap-2 min-h-11 text-base text-slate-500 hover:text-rose-700 cursor-pointer"><Flag className="w-4 h-4" /> Something is wrong with this profile</button>
      {open && (
        <Sheet title={state === 'sent' ? 'Thank you' : 'What is wrong?'} onClose={() => { setOpen(false); setState(''); setReason(''); }}>
          <div className="p-5 sm:p-6 pt-2 sm:pt-2">
            {state === 'sent' ? <p className="text-base text-slate-600">We will look at it. {person.name} does not see who told us.</p> : (
              <>
                <div className="flex flex-wrap gap-2">{['The details are not true', 'This is someone else’s name', 'Asks for money', 'Is rude or threatens'].map((one) => <button key={one} type="button" aria-pressed={reason === one} onClick={() => setReason(one)} className="editor-chip">{one}</button>)}</div>
                <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={400} aria-label="In your own words" placeholder="Or in your own words" className="account-input text-base mt-4" />
                {state === 'failed' && <p role="alert" className="mt-3 text-base font-semibold text-rose-700">That could not be sent. Try again.</p>}
                <button type="button" disabled={!reason.trim() || state === 'busy'} onClick={() => { setState('busy'); reportPerson(person, currentUser.uid, reason).then(() => setState('sent'), () => setState('failed')); }} className="btn btn-primary mt-4">Tell us</button>
              </>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
};
