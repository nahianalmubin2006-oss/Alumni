import React from 'react';
import { Code, GraduationCap, HeartHandshake, Mail } from 'lucide-react';
import { CreatorPhoto } from '../components/CreatorPhoto';
import { StatTile } from '../components/StatTile';
import { useData } from '../context/DataContext';

interface CreatorViewProps {
  onNavigate: (page: string) => void;
  onBack?: () => void;
}

const EMAIL = 'nahianalmubin2006@gmail.com';

const HOPES = [
  { title: 'A junior finds a senior', text: 'One honest answer at the right time can save a year.', tone: 'kind-questions' },
  { title: 'An old friend turns up', text: 'The one from the next bench, whose number you lost.', tone: 'kind-events' },
  { title: 'Every campus counts', text: 'Not only the famous ones. Yours too, wherever it is.', tone: 'kind-jobs' },
];

/** Who made this, and why. Written in the maker's own voice. */
export const CreatorView: React.FC<CreatorViewProps> = ({ onNavigate }) => {
  const { universities, departments, alumni } = useData();
  const count = (names: Array<string | undefined>) => new Set(names.filter(Boolean).map((name) => name!.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, ''))).size;
  return (
    <>
      <section className="creator-hero">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 creator-hero-in">
          <div>
            <h1 className="display text-5xl sm:text-6xl lg:text-7xl font-extrabold leading-[1.02]">Hi, I am Nahian.</h1>
            <p className="mt-4 text-lg sm:text-xl text-white/90 max-w-xl leading-relaxed">I study computer science, and nothing excites me more than being able to help someone. That is how AlumniSphere began.</p>
            <ul className="mt-6 flex flex-wrap gap-2.5">
              <li className="creator-fact"><GraduationCap className="w-5 h-5" /> CSE, Bangladesh University of Professionals</li>
              <li className="creator-fact"><Code className="w-5 h-5" /> Built this site</li>
              <li className="creator-fact"><HeartHandshake className="w-5 h-5" /> Loves to help</li>
            </ul>
          </div>
          <CreatorPhoto name="Nahian Al Mubin" />
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
        <blockquote data-arrive className="creator-motto display">Somebody from your campus has already been where you want to go. <span>Let us find them.</span></blockquote>

        <section data-arrive className="mt-12 sm:mt-16 grid md:grid-cols-[1fr_1.6fr] gap-x-12 gap-y-4">
          <h2 className="section-title">Why I am building this</h2>
          <div className="space-y-4 text-lg text-slate-700 leading-relaxed">
            <p>After graduation everyone scatters, and the group chat goes quiet. A junior who needs advice does not know whom to ask. A senior who would gladly help never hears the question.</p>
            <p>They once walked through the same gate. They only need a place to meet again, and building things is what I am learning to do. So I am building that place, for every university in Bangladesh.</p>
          </div>
        </section>

        <section className="mt-12 sm:mt-16">
          <h2 className="section-title">What I hope happens here</h2>
          <ul className="mt-5 sm:mt-8 grid md:grid-cols-3 gap-3 md:gap-5">
            {HOPES.map(({ title, text, tone }) => (
              <li key={title} data-arrive className={`creator-hope ${tone}`}><h3 className="display text-2xl font-bold leading-tight">{title}</h3><p className="mt-2 text-base leading-relaxed">{text}</p></li>
            ))}
          </ul>
        </section>

        <div className="mt-10 grid grid-cols-3 gap-3">
          <StatTile value={count(universities.map((u) => u.name))} label="universities" />
          <StatTile value={count(departments.map((d) => d.name))} label="departments" />
          <StatTile value={alumni.filter((a) => a.status === 'APPROVED').length} label="graduates" />
        </div>

        <section data-arrive className="mt-12 rounded-3xl bg-blue-700 text-white p-6 sm:p-9 flex flex-wrap items-center justify-between gap-5">
          <div>
            <h2 className="display text-2xl font-bold">Found a mistake, or have an idea?</h2>
            <p className="mt-1 text-white/85 break-all">Write to me: {EMAIL}</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <a href={`mailto:${EMAIL}`} className="btn btn-join"><Mail className="w-4 h-4" /> Write to me</a>
            <button type="button" onClick={() => onNavigate('terms')} className="btn btn-glass">Terms and privacy</button>
          </div>
        </section>
      </div>
    </>
  );
};
