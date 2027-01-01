import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { batchmates, nextGoal } from '../../member/belonging';
import { profileProgress } from '../../member/questions';
import { GateProgress } from './GateProgress';

/** One quiet line that leads to the batch page. Everything that asks for something lives there. */
export const BatchLink: React.FC<{ onOpen: () => void; className?: string }> = ({ onOpen, className = '' }) => {
  const { userProfile } = useAuth();
  const { alumni } = useData();
  if (!userProfile?.university) return null;
  const progress = profileProgress(userProfile);
  const year = userProfile.profileType === 'Alumni' ? userProfile.graduationYear : '';
  const here = batchmates(alumni, userProfile.university, userProfile.department, year).filter((a) => a.userId !== userProfile.uid).length + 1;
  const missing = nextGoal(here) - here;
  return (
    <button type="button" onClick={onOpen} className={`batch-link ${className}`}>
      <span className="batch-link-gate"><GateProgress bricks={progress.bricks} photo={userProfile.photoUrl} /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold leading-snug">{year ? `Class of ${year}` : 'Your batch'}</span>
        <span className="block text-base leading-snug opacity-85">{missing} {missing === 1 ? 'seat is' : 'seats are'} waiting{progress.open.length > 0 && `, and your gate is ${progress.percent}% built`}</span>
      </span>
      <ArrowRight className="w-5 h-5 shrink-0" aria-hidden="true" />
    </button>
  );
};
