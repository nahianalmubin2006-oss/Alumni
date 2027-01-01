import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { Face } from '../components/Face';
import { HeadlineRow, toFeedItem, useHeadlines } from '../components/Headlines';
import { MemberBadge } from '../components/MemberBadge';
import { useNotableAlumni } from '../components/NotableAlumni';
import { PageHead } from '../components/PageHead';
import { UniversityLogo } from '../components/UniversityLogo';
import { useData } from '../context/DataContext';
import { RAW_DEPARTMENT_CATALOG } from '../data/initialData';
import { getUniversityInfo, matchesUniversitySearch } from '../data/universityInfo';
import { useTypedExamples } from '../motion/motion';
import { searchNames } from '../utils/nameSearch';
import { uniquePeople } from '../utils/uniquePeople';

interface SearchPageViewProps {
  initialQuery?: string;
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
}

const TABS = ['Everything', 'Universities', 'Departments', 'People', 'News'] as const;
type Tab = (typeof TABS)[number];
const SUGGESTIONS = ['BUET', 'Pharmacy', 'Software Engineer', 'Canada', 'Shakib Al Hasan'];
const FEW = 6;

const everyWord = (query: string, ...fields: Array<string | undefined>) => {
  const text = fields.filter(Boolean).join(' ').toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word));
};

export const SearchPageView: React.FC<SearchPageViewProps> = ({ initialQuery = '', onNavigate }) => {
  const { universities, departments, alumni, students, news } = useData();
  const { items: headlines } = useHeadlines();
  const { people: wellKnown } = useNotableAlumni();
  const [query, setQuery] = useState(initialQuery);
  const [tab, setTab] = useState<Tab>('Everything');
  const searchBox = useTypedExamples(SUGGESTIONS);

  useEffect(() => setQuery(initialQuery), [initialQuery]);

  const q = query.trim();
  const found = useMemo(() => {
    if (q.length < 2) return { Universities: [], Departments: [], People: [], News: [] };
    const names = [...new Set(universities.map((u) => u.name))];
    const named = searchNames(names, q, (name) => getUniversityInfo(name)?.short || '');
    const Universities = [...named, ...names.filter((name) => !named.includes(name) && matchesUniversitySearch(name, q))];
    const departmentNames = [...new Map([...RAW_DEPARTMENT_CATALOG.map((d) => d.name), ...departments.map((d) => d.name)]
      .map((name) => [name.toLowerCase().replace(/&/g, 'and').replace(/\W/g, ''), name])).values()];

    const members = uniquePeople(alumni)
      .filter((a) => a.status === 'APPROVED' && everyWord(q, a.name, a.jobRole, a.company, a.university, getUniversityInfo(a.university)?.short, a.department, a.country, a.city, a.graduationYear))
      .map((a) => ({
        key: a.id, name: a.name, photo: a.photoUrl, about: [a.jobRole, a.company].filter(Boolean).join(', '),
        place: [a.university, a.graduationYear].filter(Boolean).join(', '),
        badge: <MemberBadge type="Alumni" verified={a.isVerified} />,
        open: () => onNavigate('alumniProfile', { id: a.id, name: a.name }),
      }));
    const studying = students
      .filter((s) => everyWord(q, s.name, s.university, s.department))
      .map((s) => ({
        key: s.id, name: s.name, photo: s.photoUrl, about: s.department || '', place: s.university || '',
        badge: <MemberBadge type="Student" verified={false} />,
        open: () => onNavigate('alumniProfile', { id: s.id, name: s.name }),
      }));
    const famous = wellKnown
      .filter((p) => everyWord(q, p.name, p.about, ...p.universities, ...p.universities.map((u) => getUniversityInfo(u)?.short)))
      .slice(0, 60)
      .map((p) => ({
        key: p.id, name: p.name, photo: p.photo ? `/people/${p.id}.webp` : undefined, about: p.about, place: p.universities.join(', '),
        badge: <span className="text-sm font-semibold text-slate-500">On Wikipedia</span>, link: p.wikipedia,
      }));

    return {
      Universities,
      Departments: searchNames(departmentNames, q),
      People: [...members, ...studying, ...famous] as Array<(typeof members)[number] & { link?: string }>,
      News: [
        ...news.filter((n) => n.status === 'PUBLISHED' && !n.isAiGenerated && everyWord(q, n.title, n.summary, n.university))
          .map((n) => ({ id: n.id, title: n.title, source: n.authorName, publishedAt: n.publishedAt || n.createdAt, university: n.university, url: `/news/view?id=${n.id}` })),
        ...headlines.filter((h) => everyWord(q, h.title, h.source, h.university)).map(toFeedItem),
      ],
    };
  }, [q, universities, departments, alumni, students, news, headlines, wellKnown, onNavigate]);

  const total = Object.values(found).reduce((sum, rows) => sum + rows.length, 0);
  const shows = (name: Tab) => (tab === 'Everything' || tab === name) && name !== 'Everything' && found[name].length > 0;
  const limit = tab === 'Everything' ? FEW : 60;
  const heading = (name: Exclude<Tab, 'Everything'>) => (
    <div className="flex items-end justify-between gap-4">
      <h2 className="section-title">{name}</h2>
      {tab === 'Everything' && found[name].length > FEW && (
        <button type="button" onClick={() => setTab(name)} className="link-more">See all {found[name].length}</button>
      )}
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <PageHead title="Search" text="A person, a university, a subject, a company or a country." />

      <label className="relative block mt-6 sm:mt-8">
        <span className="sr-only">Search everything</span>
        <Search className="w-6 h-6 text-slate-400 absolute left-5 top-1/2 -translate-y-1/2" aria-hidden="true" />
        <input
          ref={searchBox}
          autoFocus={!initialQuery}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Start typing"
          className="account-input big-search"
        />
        {query && (
          <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        )}
      </label>

      {total > 0 && (
        <div className="segmented mt-5" role="group" aria-label="What to show">
          {TABS.filter((name) => name === 'Everything' || found[name].length > 0).map((name) => (
            <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)}>
              {name}{name !== 'Everything' && ` ${found[name].length}`}
            </button>
          ))}
        </div>
      )}

      <p role="status" className="sr-only">{q.length >= 2 ? `${total} results` : ''}</p>

      <div className="mt-8 space-y-12">
        {shows('Universities') && (
          <section>
            {heading('Universities')}
            <ul className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {found.Universities.slice(0, limit).map((name) => (
                <li key={name} className="card">
                  <button type="button" onClick={() => onNavigate('universityDetail', { name })} className="result-row">
                    <UniversityLogo name={name} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold navy leading-snug">{name}</span>
                      <span className="block text-sm text-slate-500">{[getUniversityInfo(name)?.short, getUniversityInfo(name)?.location].filter(Boolean).join(', ')}</span>
                    </span>
                    <ArrowRight className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {shows('Departments') && (
          <section>
            {heading('Departments')}
            <ul className="mt-4 flex flex-wrap gap-2.5">
              {found.Departments.slice(0, tab === 'Everything' ? 10 : 80).map((name) => (
                <li key={name}><button type="button" onClick={() => onNavigate('departmentUniversities', { dept: name })} className="btn btn-secondary">{name}</button></li>
              ))}
            </ul>
          </section>
        )}

        {shows('People') && (
          <section>
            {heading('People')}
            <ul className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {found.People.slice(0, limit).map((person) => {
                const row = (
                  <>
                    <Face name={person.name} photo={person.photo} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold navy leading-snug">{person.name}</span>
                      {person.about && <span className="block text-sm text-slate-600 line-clamp-2">{person.about}</span>}
                      <span className="block text-sm text-slate-500 truncate">{person.place}</span>
                      <span className="block mt-1.5">{person.badge}</span>
                    </span>
                  </>
                );
                return (
                  <li key={person.key} className="card">
                    {person.link
                      ? <a href={person.link} target="_blank" rel="noopener noreferrer" className="result-row">{row}</a>
                      : <button type="button" onClick={person.open} className="result-row">{row}</button>}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {shows('News') && (
          <section>
            {heading('News')}
            <div className="mt-2 max-w-3xl divide-y divide-slate-200">{found.News.slice(0, limit).map((item) => <HeadlineRow key={item.id} item={item} />)}</div>
          </section>
        )}

        {total === 0 && (
          <div className="py-4">
            <p className="text-lg text-slate-600">
              {q.length >= 2 ? <>Nothing matches “{q}”. Check the spelling, or try one of these.</> : 'Not sure where to start? Try one of these.'}
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              {SUGGESTIONS.map((text) => <button key={text} type="button" onClick={() => setQuery(text)} className="btn btn-secondary">{text}</button>)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
