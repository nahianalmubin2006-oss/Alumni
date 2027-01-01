import React, { useEffect, useMemo, useState } from 'react';
import { useData } from '../../context/DataContext';
import { getUniversityInfo } from '../../data/universityInfo';
import { plainKey } from '../../member/belonging';
import { CountUp } from '../../motion/CountUp';
import { Globe } from '../../motion/Globe';
import { halfway, kilometres, loadPlaces, type Places } from '../../utils/geo';
import { uniquePeople } from '../../utils/uniquePeople';
import { Odometer } from '../CountHero';

interface JourneyProps {
  name: string;
  /** Record and account ids, so nobody is counted as their own company. */
  ids: Array<string | undefined>;
  university?: string;
  city?: string;
  country?: string;
  /** Graduation year. Left out for people who are still studying. */
  year?: string;
  /** Given on someone's own profile. */
  onAddPlace?: () => void;
}

/** How far someone has come, counted from the gate of their campus. */
export const Journey: React.FC<JourneyProps> = ({ name, ids, university, city, country, year, onAddPlace }) => {
  const { alumni } = useData();
  const [places, setPlaces] = useState<Places | null>(null);
  useEffect(() => {
    let left = false;
    loadPlaces().then((loaded) => !left && setPlaces(loaded)).catch(() => undefined);
    return () => { left = true; };
  }, []);
  const company = useMemo(
    () => (country && university ? uniquePeople(alumni).filter((a) => a.status === 'APPROVED' && a.country === country && plainKey(a.university) === plainKey(university) && !ids.includes(a.id) && !ids.includes(a.userId)).length : 0),
    [alumni, country, university, ids.join()]
  );

  const campus = places?.campus(university);
  if (!places || !campus || !university) return null;
  const exact = places.city(city, country);
  const now = exact || places.country(country);
  if (!now && !onAddPlace) return null;

  const mine = Boolean(onAddPlace);
  const short = getUniversityInfo(university)?.short || university;
  const where = city?.split(',')[0] || country || '';
  const distance = now ? Math.round(kilometres(campus, now)) : 0;
  // Without the city the distance is only known roughly, and inside one town it says nothing.
  const isFar = Boolean(now) && distance >= 30 && (Boolean(exact) || country !== 'Bangladesh');
  const graduated = Number(/\b(19|20)\d\d\b/.exec(year || '')?.[0]) || 0;
  const years = graduated ? new Date().getFullYear() - graduated : 0;
  if (now && !isFar && !mine) return null;
  const middle = now && isFar ? halfway(campus, now) : undefined;
  const abroad = Boolean(country) && country !== 'Bangladesh';

  return (
    <section className="journey" aria-label={mine ? 'How far you have come' : `How far ${name} has come`}>
      <div className="journey-words">
        {!now ? (
          <>
            <h2 className="display text-3xl sm:text-4xl font-bold leading-tight">How far have you come?</h2>
            <p className="mt-2 text-base sm:text-lg text-white/85">Add the city you live in, and a line is drawn to it from {short}.</p>
            <button type="button" onClick={onAddPlace} className="btn btn-join mt-5">Add my city</button>
          </>
        ) : (
          <>
            {isFar ? (
              <h2>
                <span className="journey-number display">{exact ? '' : <span className="text-[0.5em]">about&nbsp;</span>}<Odometer key={distance} value={exact ? distance : Math.round(distance / 100) * 100} /><small>km</small></span>
                <span className="block mt-1 text-lg sm:text-xl font-semibold">from {short} to {where}</span>
              </h2>
            ) : (
              <h2 className="display text-3xl sm:text-4xl font-bold leading-tight">{exact ? `Never far from ${short}` : `From ${short}, in ${where}`}</h2>
            )}
            <dl className="journey-facts">
              {years > 0 && <div><dd><CountUp value={years} /></dd><dt>{years === 1 ? 'year' : 'years'} since graduating</dt></div>}
              {abroad && company > 0 && <div><dd><CountUp value={company} /></dd><dt>{company === 1 ? 'other' : 'others'} from {short} in {country === 'United States' ? 'the United States' : country === 'United Kingdom' ? 'the United Kingdom' : country}</dt></div>}
              {abroad && company === 0 && <div><dd>1st</dd><dt>from {short} in {country} on this site</dt></div>}
            </dl>
          </>
        )}
      </div>
      <Globe
        home={campus}
        active={now && isFar ? 'now' : 'campus'}
        points={[{ key: 'campus', at: campus, label: short }, ...(now && isFar ? [{ key: 'now', at: now, label: where }] : [])]}
        look={middle}
        className={`journey-globe ${isFar ? 'shows-all' : ''}`}
      />
    </section>
  );
};
