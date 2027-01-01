import React from 'react';
import { unitOf } from '../data/faculties';
import { BadgeCheck, Handshake } from 'lucide-react';
import { getUniversityInfo } from '../data/universityInfo';
import type { AlumniRecord } from '../types';
import { isMentor } from '../utils/hasJoined';
import { Face } from './Face';

export const gradYear = (person: AlumniRecord): number | null => {
  const found = /\b(19|20)\d\d\b/.exec(`${person.graduationYear || ''} ${person.batch || ''}`);
  return found ? Number(found[0]) : null;
};

/** One graduate in a list. */
export const GradCard: React.FC<{ person: AlumniRecord; onOpen: () => void; yours?: boolean }> = ({ person, onOpen, yours }) => {
  const year = gradYear(person);
  return (
    <li className="card grad-card">
      <button type="button" onClick={onOpen}>
        <span className="grad-top">
          <Face name={person.name} photo={person.photoUrl} className="grad-face" />
          {year && <span className="grad-year display" aria-hidden="true">{year}</span>}
        </span>
        <span className="grad-words">
          <span className="block text-lg font-bold navy leading-snug">{person.name}{person.isVerified && <BadgeCheck role="img" aria-label="Checked" className="inline-block w-5 h-5 ml-1 -mt-0.5 text-blue-600" />}</span>
          <span className="block text-base text-slate-700 leading-snug mt-0.5 line-clamp-2">{[person.jobRole, person.company].filter(Boolean).join(', ')}</span>
          <span className="block text-[0.9375rem] text-slate-500 leading-snug mt-2">{[person.department, getUniversityInfo(person.university)?.short || person.university].filter(Boolean).join(', ')}</span>
          <span className="grad-tags">
            {person.country && <span>{person.country}</span>}
            {yours && <span className="is-yours">Your {unitOf(person.university)}</span>}
            {isMentor(person) && <span className="is-mentor"><Handshake className="w-3.5 h-3.5" /> Mentor</span>}
          </span>
        </span>
        {year && <span className="sr-only">Class of {year}</span>}
      </button>
    </li>
  );
};
