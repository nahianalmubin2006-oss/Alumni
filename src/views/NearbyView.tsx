import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { neighbours, radarSpot } from '../community/nearby';
import { AutoMore } from '../components/AutoMore';
import { shortName } from '../components/community/Pieces';
import { Face } from '../components/Face';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { CountUp } from '../motion/CountUp';
import { loadPlaces, type Places } from '../utils/geo';
import { uniquePeople } from '../utils/uniquePeople';

interface NearbyViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
}

const REACH = [[40, 'This city'], [150, '150 km'], [500, '500 km']] as const;

/** Graduates around someone, by city. An exact address is never asked for and never shown. */
export const NearbyView: React.FC<NearbyViewProps> = ({ onNavigate }) => {
  const { currentUser, userProfile } = useAuth();
  const { alumni } = useData();
  const [places, setPlaces] = useState<Places | null>(null);
  const [picked, setPicked] = useState('');
  const [reach, setReach] = useState<number>(40);
  const [pages, setPages] = useState(1);
  useEffect(() => {
    let left = false;
    loadPlaces().then((loaded) => !left && setPlaces(loaded), () => undefined);
    return () => { left = true; };
  }, []);

  const people = useMemo(() => uniquePeople(alumni).filter((a) => a.status === 'APPROVED' && a.publicDirectoryVisible !== false && (!currentUser || a.userId !== currentUser.uid)), [alumni, currentUser]);
  const own = userProfile?.city && userProfile.country ? `${userProfile.city}|${userProfile.country}` : '';
  const cities = useMemo(() => {
    if (!places) return [];
    const counts = new Map<string, number>();
    people.forEach((a) => {
      if (!places.city(a.city, a.country)) return;
      const name = `${a.city}|${a.country}`;
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [people, places]);
  const ownKnown = own && places?.city(userProfile!.city, userProfile!.country) ? own : '';
  const chosen = picked || ownKnown || cities[0]?.[0] || '';
  const [city, country] = chosen.split('|');
  const here = places?.city(city, country) || null;
  const found = useMemo(() => (places && here ? neighbours(people, places, here, reach, userProfile?.university) : []), [people, places, here, reach, userProfile?.university]);
  const name = city?.split(',')[0] || '';
  const campus = userProfile?.university ? found.filter((one) => one.person.university === userProfile.university).length : 0;

  return (
    <>
      <section className="shelf-hero shelf-nearby">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 grid md:grid-cols-2 items-center gap-x-10 gap-y-6">
          <div>
            <button type="button" onClick={() => onNavigate('community')} className="shelf-back"><ArrowLeft className="w-4 h-4" /> Community</button>
            <h1 className="display text-4xl sm:text-5xl font-extrabold leading-[1.04] text-balance"><span className="text-marigold"><CountUp value={found.length} /></span> {found.length === 1 ? 'graduate' : 'graduates'} {reach === 40 ? 'in' : 'around'} {name || 'your city'}</h1>
            <p className="mt-3 text-base sm:text-lg text-white/85 max-w-md">{campus > 0 ? `${campus} of them ${campus === 1 ? 'is' : 'are'} from ${shortName(userProfile!.university)}. ` : ''}We only know the city someone chose to write down, never an address.</p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <label>
                <span className="sr-only">City</span>
                <select value={chosen} onChange={(e) => { setPicked(e.target.value); setPages(1); }} className="account-input text-base radar-city">
                  {ownKnown && !cities.some(([key]) => key === ownKnown) && <option value={ownKnown}>{ownKnown.replace('|', ', ')}</option>}
                  {cities.map(([key, count]) => <option key={key} value={key}>{key.replace('|', ', ')} ({count})</option>)}
                </select>
              </label>
              <div className="segmented" role="group" aria-label="How far">{REACH.map(([value, label]) => <button key={value} type="button" aria-pressed={reach === value} onClick={() => { setReach(value); setPages(1); }}>{label}</button>)}</div>
            </div>
            {!own && <button type="button" onClick={() => onNavigate('account', currentUser ? { tab: 'overview' } : { mode: 'signup' })} className="btn btn-join mt-4">{currentUser ? 'Add my own city' : 'Join, and be found too'}</button>}
          </div>
          <div className="radar">
            <span className="radar-sweep" aria-hidden="true" />
            {[100, 66, 33].map((size) => <span key={size} className="radar-ring" style={{ width: `${size}%` }} aria-hidden="true" />)}
            <span className="radar-me display">{userProfile && chosen === own ? 'You' : name.slice(0, 12)}</span>
            {here && found.slice(0, 12).map((one, index) => {
              const { x, y } = radarSpot(one, here, reach, index);
              return <button key={`${chosen}${reach}${one.person.id}`} type="button" title={`${one.person.name}, ${one.city}`} aria-label={`${one.person.name}, ${one.city}`} onClick={() => onNavigate('alumniProfile', { id: one.person.id, name: one.person.name })} className="radar-person" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${0.15 + index * 0.08}s` }}><Face name={one.person.name} photo={one.person.photoUrl} className="w-full h-full text-sm" /></button>;
            })}
          </div>
        </div>
      </section>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {places && found.length === 0 ? (
          <div className="shelf-empty"><h2 className="display text-2xl sm:text-3xl font-bold navy">Nobody around {name || 'here'} yet</h2><p className="mt-2 text-lg text-slate-600">Look further away, or send this page to someone who lives there.</p></div>
        ) : (
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {found.slice(0, pages * 18).map(({ person, city: where, distance }) => (
              <li key={person.id} className="card">
                <button type="button" onClick={() => onNavigate('alumniProfile', { id: person.id, name: person.name })} className="result-row">
                  <Face name={person.name} photo={person.photoUrl} className="w-14 h-14 text-lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-bold navy leading-snug">{person.name}</span>
                    <span className="block text-base text-slate-600 leading-snug line-clamp-2">{[person.jobRole, person.company].filter(Boolean).join(', ')}</span>
                    <span className="block text-[0.9375rem] text-slate-500 mt-1">{[[shortName(person.university), person.graduationYear].filter(Boolean).join(' '), `${where}${distance >= 15 ? `, about ${Math.round(distance / 10) * 10} km away` : ''}`].join(' · ')}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <AutoMore shown={Math.min(found.length, pages * 18)} total={found.length} onMore={() => setPages((now) => now + 1)} />
      </div>
    </>
  );
};
