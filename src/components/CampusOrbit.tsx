import React, { useEffect, useRef, useState } from 'react';
import { getUniversityInfo } from '../data/universityInfo';
import { motionAllowed, whileVisible } from '../motion/motion';
import { Odometer } from './CountHero';

interface CampusOrbitProps {
  universities: string[];
  /** What the middle counts, one after the other. */
  totals: Array<{ value: number; label: string }>;
  onOpen: (name: string) => void;
}

const INNER = 6;

/** University crests circling the numbers of the whole network. They can be spun by hand. */
export const CampusOrbit: React.FC<CampusOrbitProps> = ({ universities, totals, onOpen }) => {
  const stage = useRef<HTMLDivElement>(null);
  const [turn, setTurn] = useState(0);
  const [lit, setLit] = useState(0);
  const total = totals[turn % totals.length];
  const named = universities[lit];

  useEffect(() => {
    const box = stage.current;
    if (!box || !motionAllowed()) return;
    const spins = box.getAnimations({ subtree: true }).filter((animation) => (animation as CSSAnimation).animationName?.startsWith('orbit'));
    let holding = false;
    let speed = 1;
    let waited = 0;
    let beats = 0;
    const setSpeed = (next: number) => {
      speed = next;
      spins.forEach((spin) => { spin.playbackRate = next; });
    };
    const halt = whileVisible(box, (elapsed) => {
      if (!holding && Math.abs(speed - 1) > 0.02) setSpeed(speed + (1 - speed) * (1 - Math.exp(-elapsed / 700)));
      waited += elapsed;
      if (waited < 2200 || holding || box.matches(':hover')) return;
      waited = 0;
      beats += 1;
      setLit((now) => (now + 7) % universities.length);
      if (beats % 2 === 0) setTurn((now) => now + 1);
    });
    const grab = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const area = box.getBoundingClientRect();
      const angleOf = (move: PointerEvent) => (Math.atan2(move.clientY - area.top - area.height / 2, move.clientX - area.left - area.width / 2) * 180) / Math.PI;
      let angle = angleOf(event);
      let at = performance.now();
      let turned = 0;
      holding = true;
      let flung = 1;
      const pull = (move: PointerEvent) => {
        if (move.pointerId !== event.pointerId) return;
        const next = angleOf(move);
        const step = ((next - angle + 540) % 360) - 180;
        const now = performance.now();
        turned += Math.abs(step);
        if (turned > 4) box.classList.add('is-held');
        if (speed !== 0) setSpeed(0);
        // Ninety seconds make one round, so this many milliseconds belong to one degree.
        spins.forEach((spin) => { spin.currentTime = Number(spin.currentTime || 0) + step * 250 + 90000 * (Number(spin.currentTime || 0) + step * 250 < 0 ? 1 : 0); });
        flung = Math.max(-28, Math.min(28, (step * 250) / Math.max(8, now - at)));
        angle = next;
        at = now;
      };
      const release = () => {
        holding = false;
        if (turned > 4) setSpeed(performance.now() - at > 120 ? 0.01 : flung);
        window.setTimeout(() => box.classList.remove('is-held'), 30);
        window.removeEventListener('pointermove', pull);
        window.removeEventListener('pointerup', release);
        window.removeEventListener('pointercancel', release);
      };
      window.addEventListener('pointermove', pull, { passive: true });
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
    };
    box.addEventListener('pointerdown', grab);
    return () => {
      halt();
      box.removeEventListener('pointerdown', grab);
    };
  }, [universities.length]);

  const ring = (names: string[], offset: number, look: string) => (
    <ul className={`orbit-ring ${look}`}>
      {names.map((name, index) => {
        const info = getUniversityInfo(name);
        const place = offset + index;
        return (
          <li key={name} style={{ ['--angle' as string]: `${(360 / names.length) * index}deg` }}>
            <span className="orbit-upright">
              <button
                type="button"
                title={name}
                aria-label={name}
                draggable={false}
                className={place === lit ? 'is-lit' : ''}
                style={{ animationDelay: `${0.25 + place * 0.05}s` }}
                onPointerEnter={(event) => event.pointerType === 'mouse' && setLit(place)}
                onFocus={() => setLit(place)}
                onClick={() => !stage.current?.classList.contains('is-held') && onOpen(name)}
              >
                <img src={info?.logo} alt="" draggable={false} />
              </button>
            </span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div>
      <div ref={stage} className="orbit">
        {ring(universities.slice(INNER), INNER, 'orbit-outer')}
        {ring(universities.slice(0, INNER), 0, 'orbit-inner')}
        <div className="orbit-heart">
          <p key={turn} className="orbit-total">
            <b className="display"><Odometer value={total.value} /></b>
            <span>{total.label}</span>
          </p>
        </div>
      </div>
      <button type="button" onClick={() => onOpen(named)} className="orbit-name">
        <span key={named}>{named}</span>
      </button>
    </div>
  );
};
