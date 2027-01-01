import React, { useEffect, useState } from 'react';
import { Check, CreditCard } from 'lucide-react';
import { throwCaps } from '../motion/throwCaps';
import type { UserProfile } from '../types';
import type { FinishId } from './drawCard';
import { dropWish, hasWish, makeWish } from './wishes';

/** Counts who would like a real card, before anyone prints one. */
export const WantOne: React.FC<{ person: UserProfile; finish: FinishId }> = ({ person, finish }) => {
  const [wanted, setWanted] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);
  useEffect(() => {
    let left = false;
    hasWish(person.uid).then((yes) => !left && setWanted(yes), () => !left && setWanted(false));
    return () => { left = true; };
  }, [person.uid]);

  const change = async (to: boolean, button?: HTMLElement) => {
    setBusy(true);
    setProblem(false);
    try {
      await (to ? makeWish(person, finish) : dropWish(person.uid));
      setWanted(to);
      if (to) throwCaps(button);
    } catch { setProblem(true); }
    setBusy(false);
  };
  if (wanted === null) return null;
  return (
    <div className="want-one">
      {wanted ? (
        <>
          <p role="status"><b><Check className="inline w-5 h-5" /> You are on the list.</b> We will tell you when real cards are made. You have ordered nothing.</p>
          <button type="button" disabled={busy} onClick={() => change(false)} className="link-more">Take me off</button>
        </>
      ) : (
        <>
          <p><b>Would you like to hold it?</b> We do not print cards yet. Tell us, and we know how many people want one. It costs nothing.</p>
          <button type="button" disabled={busy} onClick={(event) => change(true, event.currentTarget)} className="btn btn-join"><CreditCard className="w-4 h-4" /> I want a real one</button>
        </>
      )}
      {problem && <p role="alert" className="text-rose-700 font-semibold">That could not be saved. Try again.</p>}
    </div>
  );
};
