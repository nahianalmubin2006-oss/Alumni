import React from 'react';
import { Mail } from 'lucide-react';
import { PageHead } from '../components/PageHead';
import { StatTile } from '../components/StatTile';
import { useData } from '../context/DataContext';

interface CreatorViewProps {
  onNavigate: (page: string) => void;
  onBack?: () => void;
}

const EMAIL = 'nahianalmubin2006@gmail.com';

export const CreatorView: React.FC<CreatorViewProps> = ({ onNavigate }) => {
  const { universities, departments, alumni } = useData();
  const count = (names: Array<string | undefined>) => new Set(names.filter(Boolean).map((name) => name!.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, ''))).size;
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <PageHead title="About AlumniSphere" text="One place where graduates of every university in Bangladesh can find each other." />
      <div className="mt-6 sm:mt-10 grid grid-cols-3 gap-3">
        <StatTile value={count(universities.map((u) => u.name))} label="universities" />
        <StatTile value={count(departments.map((d) => d.name))} label="departments" />
        <StatTile value={alumni.filter((a) => a.status === 'APPROVED').length} label="graduates" />
      </div>
      <div className="mt-10 grid md:grid-cols-2 gap-x-12 gap-y-8 text-lg text-slate-700 leading-relaxed">
        <section data-arrive>
          <h2 className="section-title">Why it exists</h2>
          <p className="mt-3">Batches scatter after graduation, and group chats go quiet. Nahian Al Mubin built AlumniSphere so that classmates can find each other again, whichever university they went to.</p>
        </section>
        <section data-arrive>
          <h2 className="section-title">Who it is for</h2>
          <p className="mt-3">Graduates who want to hear from old friends. Students who want to ask someone a few years ahead. Anyone curious where a degree can lead.</p>
        </section>
      </div>
      <section data-arrive className="mt-12 rounded-3xl bg-blue-700 text-white p-6 sm:p-9 flex flex-wrap items-center justify-between gap-5">
        <div>
          <h2 className="display text-2xl font-bold">Found a mistake, or have an idea?</h2>
          <p className="mt-1 text-white/85 break-all">{EMAIL}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <a href={`mailto:${EMAIL}`} className="btn btn-join"><Mail className="w-4 h-4" /> Write to us</a>
          <button type="button" onClick={() => onNavigate('terms')} className="btn btn-secondary">Terms and privacy</button>
        </div>
      </section>
    </div>
  );
};
