import React, { useMemo, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { Bars, countOf, fieldOf } from '../components/Bars';
import { CountHero, Marquee } from '../components/CountHero';
import { GradCard, gradYear } from '../components/GradCard';
import { SearchSelect } from '../components/SearchSelect';
import { StatTile } from '../components/StatTile';
import { YearWall } from '../components/YearWall';
import { useData } from '../context/DataContext';
import { getUniversityInfo } from '../data/universityInfo';
import { uniquePeople } from '../utils/uniquePeople';

interface AlumniAnalyticsViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
  initialParams?: Record<string, string>;
}

const EMPTY = { university: '', department: '', field: '', company: '', country: '', year: 0 };

/** Where a degree leads, counted from the people in the directory. Every bar narrows all the others. */
export const AlumniAnalyticsView: React.FC<AlumniAnalyticsViewProps> = ({ onNavigate, onBack, initialParams }) => {
  const { alumni } = useData();
  const [chosen, setChosen] = useState({ ...EMPTY, university: initialParams?.uni || '', department: initialParams?.dept || '' });
  const people = useMemo(() => uniquePeople(alumni).filter((a) => a.status === 'APPROVED' && a.publicDirectoryVisible !== false), [alumni]);
  const employers = useMemo(() => [...new Set(people.map((a) => a.company?.trim()).filter((name): name is string => Boolean(name)))], [people]);

  /** People who fit every choice except one, so that a list still shows what else could be picked from it. */
  const fitting = (except?: keyof typeof EMPTY) => people.filter((a) =>
    (except === 'university' || !chosen.university || a.university === chosen.university)
    && (except === 'department' || !chosen.department || a.department === chosen.department)
    && (except === 'field' || !chosen.field || fieldOf(a.sector) === chosen.field)
    && (except === 'company' || !chosen.company || a.company?.trim() === chosen.company)
    && (except === 'country' || !chosen.country || a.country === chosen.country)
    && (except === 'year' || !chosen.year || gradYear(a) === chosen.year));
  const found = fitting();
  const pick = (name: keyof typeof EMPTY, value: string) => setChosen((now) => ({ ...now, [name]: now[name] === value ? '' : value }));
  const years = useMemo(() => {
    const counts = new Map<number, number>();
    people.forEach((a) => { const year = gradYear(a); if (year) counts.set(year, 0); });
    fitting('year').forEach((a) => { const year = gradYear(a); if (year) counts.set(year, (counts.get(year) || 0) + 1); });
    return counts;
  }, [people, chosen]);
  const chips = (Object.entries(chosen) as Array<[keyof typeof EMPTY, string | number]>).filter(([, value]) => value);
  const abroad = found.filter((a) => a.country && a.country !== 'Bangladesh').length;

  return (
    <>
      <CountHero
        title="Where graduates end up" total={employers.length} unit="places of work"
        text="Pick a subject and see where it led other people."
        before={<button type="button" onClick={() => (onBack ? onBack() : onNavigate('alumni'))} className="back-link count-hero-back"><ArrowLeft className="w-4 h-4" /> Graduates</button>}
      >
        {[0, 1].map((row) => (
          <Marquee key={row} reverse={row === 1} seconds={90 + row * 20}>
            {employers.filter((name) => name.length <= 34).filter((_, index) => index % 2 === row).slice(0, 18).map((name, index) => <span key={name} className={`marquee-subject subject-${['blue', 'gold', 'sky'][index % 3]}`}>{name}</span>)}
          </Marquee>
        ))}
      </CountHero>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <div className="grid sm:grid-cols-2 gap-3">
          <SearchSelect kind="university" label="University" value={chosen.university} options={countOf(people.map((a) => a.university)).map(([name]) => name)} emptyOption="All universities" placeholder="All universities" onChange={(university) => setChosen((now) => ({ ...now, university }))} />
          <SearchSelect kind="department" label="Department" value={chosen.department} options={countOf(fitting('department').map((a) => a.department)).map(([name]) => name)} emptyOption="All departments" placeholder="All departments" onChange={(department) => setChosen((now) => ({ ...now, department }))} />
        </div>
        {chips.length > 0 && (
          <ul className="mt-4 flex flex-wrap items-center gap-2" aria-label="Chosen filters">
            {chips.map(([name, value]) => <li key={name}><button type="button" onClick={() => setChosen((now) => ({ ...now, [name]: EMPTY[name] }))} aria-label={`Remove ${value}`} className="chosen-chip">{name === 'year' ? `Class of ${value}` : name === 'university' ? getUniversityInfo(String(value))?.short || value : value} <X className="w-4 h-4" /></button></li>)}
            {chips.length > 1 && <li><button type="button" onClick={() => setChosen(EMPTY)} className="link-more px-2">Clear all</button></li>}
          </ul>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5" aria-live="polite">
          <StatTile value={found.length} label={found.length === 1 ? 'graduate' : 'graduates'} />
          <StatTile value={new Set(found.map((a) => a.company?.trim()).filter(Boolean)).size} label="workplaces" />
          <StatTile value={new Set(found.map((a) => a.country).filter(Boolean)).size} label="countries" />
          <StatTile value={found.length ? Math.round((abroad / found.length) * 100) : 0} suffix="%" label="live abroad" />
        </div>

        <div className="mt-8"><YearWall counts={years} value={chosen.year || null} onChange={(year) => setChosen((now) => ({ ...now, year: year || 0 }))} /></div>

        <div className="mt-8 grid lg:grid-cols-3 gap-4">
          <Bars title="What they do" rows={countOf(fitting('field').map((a) => fieldOf(a.sector)))} chosen={chosen.field} onPick={(name) => pick('field', name)} />
          <Bars title="Where they work" rows={countOf(fitting('company').map((a) => a.company))} chosen={chosen.company} onPick={(name) => pick('company', name)} />
          <Bars title="Where they live" rows={countOf(fitting('country').map((a) => a.country))} chosen={chosen.country} onPick={(name) => pick('country', name)} />
        </div>

        {found.length > 0 && (
          <section className="mt-10">
            <div className="flex items-end justify-between gap-4"><h2 className="section-title">Ask one of them</h2><button type="button" onClick={() => onNavigate('alumni')} className="link-more">All graduates</button></div>
            <ul className="mt-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">{found.slice(0, 6).map((person) => <GradCard key={person.id} person={person} onOpen={() => onNavigate('alumniProfile', { id: person.id, name: person.name })} />)}</ul>
          </section>
        )}
      </div>
    </>
  );
};
