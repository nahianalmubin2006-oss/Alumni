import React, { useEffect, useRef, useState } from 'react';
import { motionAllowed, whileVisible } from '../motion/motion';
import type { AlumniRecord } from '../types';
import { Face } from './Face';

/** Where everyone stands, in percent, and how large. */
const SPOTS: Array<[x: number, y: number, size: number]> = [
  [50, 46, 5.25], [22, 26, 4.25], [76, 22, 4.5], [88, 54, 3.75], [66, 78, 4.5], [32, 76, 4], [10, 55, 3.5], [48, 12, 3.5], [87, 86, 3.25], [12, 90, 3.25],
];
const TIES: Array<[number, number]> = [[0, 1], [0, 2], [2, 3], [3, 4], [0, 4], [4, 5], [0, 5], [5, 6], [1, 6], [1, 7], [2, 7], [4, 8], [3, 8], [5, 9], [6, 9]];

/** People joined by lines. One introduction leads to the next, over and over. */
export const PeopleWeb: React.FC<{ people: AlumniRecord[]; onOpen: (person: AlumniRecord) => void }> = ({ people, onOpen }) => {
  const box = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<{ from: number; to: number; met: number[] }>({ from: -1, to: 0, met: [0] });
  const shown = people.slice(0, SPOTS.length);

  useEffect(() => {
    if (!box.current || !motionAllowed()) return;
    let waited = 0;
    return whileVisible(box.current, (elapsed) => {
      waited += elapsed;
      if (waited < 1300) return;
      waited = 0;
      setStep(({ to, met }) => {
        if (met.length >= shown.length) return { from: -1, to: 0, met: [0] };
        // Someone who is already known introduces the next person; the newest friend goes first.
        for (const known of [to, ...[...met].reverse()]) {
          const next = TIES.filter((tie) => tie.includes(known)).map(([a, b]) => (a === known ? b : a)).find((who) => who < shown.length && !met.includes(who));
          if (next !== undefined) return { from: known, to: next, met: [...met, next] };
        }
        return { from: -1, to: 0, met: [0] };
      });
    });
  }, [shown.length]);

  return (
    <div ref={box} className="people-web">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {TIES.filter(([a, b]) => a < shown.length && b < shown.length).map(([a, b]) => {
          const isNew = (a === step.from && b === step.to) || (b === step.from && a === step.to);
          const [start, end] = b === step.from && isNew ? [SPOTS[b], SPOTS[a]] : [SPOTS[a], SPOTS[b]];
          return (
            <g key={`${a}-${b}`}>
              <line x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} className="web-tie" vectorEffect="non-scaling-stroke" />
              {isNew && <line key={step.met.length} x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]} pathLength={1} className="web-tie is-new" />}
            </g>
          );
        })}
      </svg>
      {shown.map((person, index) => (
        <button
          key={person.id} type="button" onClick={() => onOpen(person)} title={person.name} aria-label={person.name}
          className={step.met.includes(index) ? 'is-met' : ''}
          style={{ left: `${SPOTS[index][0]}%`, top: `${SPOTS[index][1]}%`, ['--face' as string]: `${SPOTS[index][2]}rem` }}
        >
          <Face name={person.name} photo={person.photoUrl} className="web-face" />
        </button>
      ))}
    </div>
  );
};
