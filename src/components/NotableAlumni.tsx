import React, { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ClaimButton } from './ClaimProfile';
import { AutoMore } from './AutoMore';
import { CountUp } from '../motion/CountUp';
import { useDrift, useTypedExamples } from '../motion/motion';
import { getUniversityInfo, matchesUniversitySearch } from '../data/universityInfo';

export interface NotablePerson {
  /** Wikidata id, also the photo file name. */
  id: string;
  name: string;
  about: string;
  field: string;
  universities: string[];
  /** What they studied, per university, when the source says. */
  studied?: Record<string, string>;
  wikipedia: string;
  linkedin?: string;
  website?: string;
  photo?: { page: string; by: string; license: string };
}

const FIELDS = ['Research and teaching', 'Business and technology', 'Arts and media', 'Sports', 'Government and law'];
const PAGE_SIZE = 24;

let cached: Promise<NotablePerson[]> | null = null;
const loadPeople = () =>
  (cached ||= import('../data/notableAlumni.json').then((module) => module.default as unknown as NotablePerson[]));

/** The file is ordered by how well known people are. Take turns between fields so one does not fill the first page. */
function mixFields(people: NotablePerson[]): NotablePerson[] {
  const seen = new Map<string, number>();
  return people
    .map((person) => {
      const turn = seen.get(person.field) || 0;
      seen.set(person.field, turn + 1);
      return { person, turn: person.field === 'Other' ? turn + 10 : turn };
    })
    .sort((a, b) => a.turn - b.turn)
    .map(({ person }) => person);
}

/** Well-known graduates from Wikipedia and Wikidata. They are not members of the site. */
export function useNotableAlumni(university = '') {
  const [people, setPeople] = useState<NotablePerson[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadPeople()
      .then((rows) => !cancelled && setPeople(rows))
      .catch(() => !cancelled && setPeople([]));
    return () => {
      cancelled = true;
    };
  }, []);
  const rows = useMemo(() => {
    const wanted = university.trim().toLowerCase();
    return mixFields((people || []).filter((p) => !wanted || p.universities.some((u) => u.toLowerCase() === wanted)));
  }, [people, university]);
  return { people: rows, loading: people === null };
}

const initials = (name: string) =>
  name.replace(/\b(Md|Mohammad|Dr|Prof)\.?\s/gi, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

const Photo: React.FC<{ person: NotablePerson; className: string }> = ({ person, className }) => {
  const [failed, setFailed] = useState(false);
  if (!person.photo || failed) {
    return (
      <span aria-hidden="true" className={`${className} shrink-0 rounded-full bg-blue-50 text-blue-700 font-bold flex items-center justify-center`}>
        {initials(person.name)}
      </span>
    );
  }
  return <img src={`/people/${person.id}.webp`} alt="" loading="lazy" onError={() => setFailed(true)} className={`${className} shrink-0 rounded-full object-cover bg-slate-100`} />;
};

/** The best-known people with a photo, at most two from any one field. */
export function pickFeatured(people: NotablePerson[], count: number): NotablePerson[] {
  const perField = new Map<string, number>();
  const picked = people.filter((p) => {
    const used = perField.get(p.field) || 0;
    if (!p.photo || used >= 2) return false;
    perField.set(p.field, used + 1);
    return true;
  });
  return picked.slice(0, count);
}

export const NotableStrip: React.FC<{ people: NotablePerson[]; onSeeAll: () => void }> = ({ people, onSeeAll }) => {
  const row = useDrift<HTMLUListElement>(18);
  const featured = pickFeatured(people, 6);
  if (featured.length < 3) return null;
  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="section-title">They studied here</h2>
        <button type="button" onClick={onSeeAll} className="link-more"><span>See all <CountUp value={people.length} /></span></button>
      </div>
      <ul ref={row} className="swipe swipe-people mt-5 sm:grid sm:grid-cols-3 lg:grid-cols-6 sm:gap-x-5 sm:gap-y-7">
        {featured.map((p) => (
          <li key={p.id}>
            <a href={p.wikipedia} target="_blank" rel="noopener noreferrer" className="group block text-center">
              <Photo person={p} className="w-28 h-28 sm:w-24 sm:h-24 mx-auto text-2xl" />
              <span className="block mt-3 text-base font-bold navy leading-snug group-hover:text-blue-700">{p.name}</span>
              <span className="mt-1 text-sm text-slate-600 leading-snug line-clamp-2">{p.about}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
};

interface NotableListProps {
  people: NotablePerson[];
  loading: boolean;
  /** Set on a university page, where naming the university again adds nothing. */
  university?: string;
  onNavigate: (page: string, params?: Record<string, string>) => void;
}

export const NotableList: React.FC<NotableListProps> = ({ people, loading, university, onNavigate }) => {
  const [query, setQuery] = useState('');
  const [field, setField] = useState('');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const searchBox = useTypedExamples(university ? ['Economist', 'Cricketer', 'Poet'] : ['BUET', 'Scientist', 'Shakib Al Hasan', 'Poet']);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people.filter(
      (p) =>
        (!field || p.field === field) &&
        (!q ||
          `${p.name} ${p.about}`.toLowerCase().includes(q) ||
          (!university && p.universities.some((u) => matchesUniversitySearch(u, q))))
    );
  }, [people, query, field, university]);

  const page = shown.slice(0, visible);
  const fields = FIELDS.filter((f) => people.some((p) => p.field === f));
  const credits = page.filter((p) => p.photo);

  if (loading) return <div className="mt-8 h-40 rounded-3xl bg-slate-100 animate-pulse" />;
  if (people.length === 0) {
    return (
      <p className="mt-8 text-base text-slate-600 max-w-xl">
        We have not found well-known graduates with a public source for this university yet.
      </p>
    );
  }

  return (
    <div className="mt-6">
      <p className="text-base text-slate-600 max-w-2xl">
        Well-known people who studied {university ? 'here' : 'at these universities'}, collected from Wikipedia and Wikidata. They have not joined AlumniSphere themselves.
      </p>
      {people.length > 8 && (
        <div className="mt-5 flex flex-col sm:flex-row gap-3">
          <label className="relative flex-1">
            <span className="sr-only">Search well-known graduates</span>
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              ref={searchBox}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setVisible(PAGE_SIZE); }}
              placeholder={university ? 'Name or profession' : 'Name, profession or university, e.g. BUET'}
              className="account-input account-input-icon"
            />
          </label>
          <label className="sm:w-64">
            <span className="sr-only">Field</span>
            <select value={field} onChange={(e) => { setField(e.target.value); setVisible(PAGE_SIZE); }} className="account-input">
              <option value="">All fields</option>
              {fields.map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
        </div>
      )}

      <ul className="mt-6 grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {page.map((p) => {
          const studied = university
            ? p.studied?.[university]
            : p.universities.map((u) => getUniversityInfo(u)?.short || u).join(', ');
          return (
            <li key={p.id} className="card px-3 py-5 sm:p-5 flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-3 sm:gap-4">
              <Photo person={p} className="w-24 h-24 sm:w-16 sm:h-16 text-2xl sm:text-lg" />
              <div className="min-w-0 w-full">
                <p className="text-base font-bold text-slate-900 leading-snug">{p.name}</p>
                {p.about && <p className="text-sm text-slate-600 mt-1 max-sm:line-clamp-3">{p.about}</p>}
                {studied &&
                  (!university && p.universities.length === 1 ? (
                    <button type="button" onClick={() => onNavigate('universityDetail', { name: p.universities[0] })} className="block max-sm:mx-auto text-sm text-slate-500 mt-1 hover:text-blue-700 cursor-pointer">{studied}</button>
                  ) : (
                    <p className="text-sm text-slate-500 mt-1">{university ? `Studied ${studied}` : studied}</p>
                  ))}
                <p className="mt-2 flex flex-wrap max-sm:justify-center gap-x-4 text-sm font-semibold text-blue-700">
                  {p.linkedin && <a href={p.linkedin} target="_blank" rel="noopener noreferrer" className="hover:underline">LinkedIn</a>}
                  <a href={p.wikipedia} target="_blank" rel="noopener noreferrer" className="hover:underline">Wikipedia</a>
                  {p.website && <a href={p.website} target="_blank" rel="noopener noreferrer" className="hover:underline">Website</a>}
                  <ClaimButton target={{ id: `notable-${p.id}`, name: p.name, university: university || p.universities[0] || '', department: p.studied?.[university || p.universities[0]]?.slice(0, 200) || '', graduationYear: '' }} onNavigate={onNavigate} from={{ page: 'notableAlumni' }} className="text-slate-500 hover:underline cursor-pointer" />
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && <p className="mt-6 text-base text-slate-600">Nobody matches that search.</p>}
      <AutoMore shown={page.length} total={shown.length} onMore={() => setVisible((v) => v + PAGE_SIZE)} upTo={240} />
      {credits.length > 0 && (
        <details className="mt-8 text-sm text-slate-500">
          <summary className="cursor-pointer">Photo credits</summary>
          <ul className="mt-3 space-y-1">
            {credits.map((p) => (
              <li key={p.id}>
                {p.name}: <a href={p.photo!.page} target="_blank" rel="noopener noreferrer" className="underline">{p.photo!.by || 'Wikimedia Commons'}</a>
                {p.photo!.license && `, ${p.photo!.license}`} (cropped)
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
};
