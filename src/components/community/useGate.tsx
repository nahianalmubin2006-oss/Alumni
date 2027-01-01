import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { rememberPlace } from '../../community/comeBack';
import { emailIsConfirmed } from '../../community/store';
import { Sheet } from './Sheet';

type Navigate = (page: string, params?: Record<string, string>) => void;

/** Asks for what is missing before someone can write: an account, a university, a confirmed email. */
export function useGate(onNavigate: Navigate, place: string, id?: string) {
  const { currentUser, userProfile, sendVerificationEmail } = useAuth();
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');

  const pass = async (): Promise<boolean> => {
    if (!currentUser || !userProfile?.university) {
      rememberPlace(place, id);
      onNavigate('account', currentUser ? {} : { mode: 'signup' });
      return false;
    }
    const confirmed = await emailIsConfirmed().catch(() => false);
    if (!confirmed) setAsking(true);
    return confirmed;
  };

  const gate = asking && (
    <Sheet title="Confirm your email first" onClose={() => { setAsking(false); setNote(''); }}>
      <div className="p-5 sm:p-6 pt-2 sm:pt-2">
        <p className="text-base text-slate-600">This keeps fake accounts away. Open the link we sent to <b className="break-all">{currentUser?.email}</b>, then come back and press the button again.</p>
        <button
          type="button" className="btn btn-primary mt-5"
          onClick={() => sendVerificationEmail().then(() => setNote('Sent. Look in your spam folder too.'), () => setNote('That did not work. Wait a few minutes and try again.'))}
        >
          Send the link again
        </button>
        <p role="status" className="mt-3 text-base font-semibold text-blue-700 min-h-6">{note}</p>
      </div>
    </Sheet>
  );
  return { pass, gate };
}
