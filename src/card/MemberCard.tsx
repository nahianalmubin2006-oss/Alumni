import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { getUniversityInfo } from '../data/universityInfo';
import { getUniversityLogo } from '../data/initialData';
import logoColors from '../data/logoColors.json';
import { motionAllowed } from '../motion/motion';
import type { UserProfile } from '../types';
import { WantOne } from './WantOne';
import { CARD, drawBack, drawFront, FINISHES, finishOf, loadCardFonts, paint, type CardFacts, type FinishId } from './drawCard';

const KEY = 'card-finish';
const COLOURS = logoColors as Record<string, string>;
const kept = (): FinishId => { try { return FINISHES.find(({ id }) => id === localStorage.getItem(KEY))?.id || 'midnight'; } catch { return 'midnight'; } };

const factsOf = (person: UserProfile): CardFacts => {
  const isStudent = person.profileType === 'Student';
  return {
    name: person.name.trim() || 'Your name',
    university: person.university || '',
    shortName: getUniversityInfo(person.university)?.short || '',
    department: person.department || '',
    standing: isStudent ? 'Student' : person.graduationYear ? `Class of ${person.graduationYear}` : '',
    work: isStudent ? '' : [person.jobRole, person.company].filter(Boolean).join(', '),
    place: isStudent ? '' : [person.city, person.country].filter(Boolean).join(', '),
    verified: person.isVerifiedAlumni === true,
    // Someone who is not in the public list would send people to a page that does not open.
    link: `https://alumnisphere-bd.web.app${isStudent || person.publicDirectoryVisible === false ? '' : `/alumni/view?id=${encodeURIComponent(person.uid || person.id)}`}`,
    colour: COLOURS[person.university || ''] || '#1f45a8',
  };
};

const loadLogo = (source?: string) => new Promise<HTMLImageElement | null>((done) => {
  // A picture from another address could not be saved afterwards, so only our own are drawn.
  if (!source?.startsWith('/')) return done(null);
  const image = new Image();
  image.onload = () => done(image);
  image.onerror = () => done(null);
  image.src = source;
});

/** Someone's card: it leans with the finger, catches the light, turns over, and can be kept as a picture. */
export const MemberCard: React.FC<{ person: UserProfile; own?: boolean }> = ({ person, own }) => {
  const facts = useMemo(() => factsOf(person), [person]);
  const [finish, setFinish] = useState<FinishId>(kept);
  const [turned, setTurned] = useState(false);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState('');
  const front = useRef<HTMLCanvasElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let left = false;
    void Promise.all([loadCardFonts(), loadLogo(getUniversityLogo(facts.university))]).then(([, image]) => { if (!left) { setLogo(image); setReady(true); } });
    return () => { left = true; };
  }, [facts.university]);

  useEffect(() => {
    if (!ready || !front.current || !back.current) return;
    const pixels = Math.min(1500, Math.ceil((stage.current?.offsetWidth || 480) * Math.max(2, window.devicePixelRatio || 1)));
    paint(front.current, pixels, (pen) => drawFront(pen, facts, finish));
    paint(back.current, pixels, (pen) => drawBack(pen, facts, finish, logo));
  }, [ready, facts, finish, logo]);

  const choose = (id: FinishId) => {
    setFinish(id);
    try { localStorage.setItem(KEY, id); } catch { /* the choice lasts until the page closes */ }
  };
  const lean = (event: React.PointerEvent) => {
    const box = stage.current;
    if (!box || !motionAllowed()) return;
    const place = box.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (event.clientX - place.left) / place.width));
    const y = Math.min(1, Math.max(0, (event.clientY - place.top) / place.height));
    box.style.setProperty('--lean-x', `${(0.5 - y) * 14}deg`);
    box.style.setProperty('--lean-y', `${(x - 0.5) * 18}deg`);
    box.style.setProperty('--light', `${(x - 0.5) * 90}%`);
  };
  const rest = () => ['--lean-x', '--lean-y', '--light'].forEach((name) => stage.current?.style.removeProperty(name));

  /** Both sides in one picture, sharp enough to print. */
  const save = async () => {
    setProblem('');
    try {
      const wide = 2022;
      const margin = 150;
      const sides = [document.createElement('canvas'), document.createElement('canvas')];
      paint(sides[0], wide, (pen) => drawFront(pen, facts, finish));
      paint(sides[1], wide, (pen) => drawBack(pen, facts, finish, logo));
      const sheet = document.createElement('canvas');
      sheet.width = wide + margin * 2;
      sheet.height = sides[0].height * 2 + margin * 3;
      const pen = sheet.getContext('2d')!;
      pen.fillStyle = '#eef1f7';
      pen.fillRect(0, 0, sheet.width, sheet.height);
      pen.shadowColor = 'rgba(11, 16, 36, 0.35)';
      pen.shadowBlur = 70;
      pen.shadowOffsetY = 32;
      sides.forEach((side, i) => pen.drawImage(side, margin, margin + i * (side.height + margin)));
      const file = await new Promise<Blob | null>((done) => sheet.toBlob(done, 'image/png'));
      if (!file) throw new Error('empty');
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: `card-${facts.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'alumnisphere'}.png` });
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    } catch {
      setProblem('The picture could not be made on this phone. Take a screenshot instead.');
    }
  };

  return (
    <div className="member-card">
      <button
        ref={stage} type="button" onClick={() => setTurned(!turned)} onPointerMove={lean} onPointerLeave={rest} onPointerCancel={rest}
        aria-label={`Card of ${facts.name}, ${[facts.department, facts.university, facts.standing].filter(Boolean).join(', ')}. Showing the ${turned ? 'back' : 'front'}. Press to turn it over.`}
        className={`member-card-stage ${ready ? 'is-ready' : ''} ${turned ? 'is-turned' : ''}`} style={{ aspectRatio: `${CARD.width} / ${CARD.height}` }}
      >
        <span className="member-card-body">
          <span className="member-card-side"><canvas ref={front} aria-hidden="true" /><i /></span>
          <span className="member-card-side is-back"><canvas ref={back} aria-hidden="true" /><i /></span>
        </span>
      </button>

      <div className="member-card-tools">
        {own && (
          <div role="group" aria-label="Finish" className="member-card-finishes">
            {FINISHES.map(({ id, name }) => {
              const { ground, foil } = finishOf(id, facts.colour);
              return <button key={id} type="button" aria-pressed={finish === id} onClick={() => choose(id)}><i style={{ background: `linear-gradient(135deg, ${ground[0]}, ${ground[1]})` }}><b style={{ background: foil[1] }} /></i>{name}</button>;
            })}
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-2.5">
          <button type="button" onClick={() => setTurned(!turned)} className="btn btn-secondary"><RefreshCw className="w-4 h-4" /> Turn it over</button>
          {own && <button type="button" onClick={save} disabled={!ready} className="btn btn-primary"><Download className="w-4 h-4" /> Save as a picture</button>}
        </div>
        {own && <WantOne person={person} finish={finish} />}
        {problem && <p role="alert" className="text-base font-semibold text-rose-700 text-center">{problem}</p>}
      </div>
    </div>
  );
};
