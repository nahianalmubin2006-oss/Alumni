import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { CountHero, Marquee } from '../components/CountHero';
import { NotableList, useNotableAlumni } from '../components/NotableAlumni';

interface NotableAlumniViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
}

export const NotableAlumniView: React.FC<NotableAlumniViewProps> = ({ onNavigate, onBack }) => {
  const { people, loading } = useNotableAlumni();
  // Only people on the first screenfuls of the list, where their photographers are named.
  const faces = people.slice(0, 24).filter((person) => person.photo);
  return (
    <>
      <CountHero
        title="Well-known graduates"
        total={people.length}
        unit="names you may know"
        text="They once sat in the same classrooms. Scroll on to see who went to yours."
        before={(
          <button type="button" onClick={() => (onBack ? onBack() : onNavigate('alumni'))} className="back-link count-hero-back">
            <ArrowLeft className="w-4 h-4" /> Graduates
          </button>
        )}
      >
        {faces.length > 0 && (
          <Marquee seconds={110}>
            {faces.map((person) => <img key={person.id} src={`/people/${person.id}.webp`} alt="" className="marquee-face" />)}
          </Marquee>
        )}
      </CountHero>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-10">
        <NotableList people={people} loading={loading} onNavigate={onNavigate} />
      </div>
    </>
  );
};
