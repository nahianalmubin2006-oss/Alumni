import React, { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { BatchFinder } from '../components/BatchFinder';
import { PeopleWall } from '../components/PeopleWall';
import { HeadlineRow, useHeadlines } from '../components/Headlines';
import { UniversityLogo } from '../components/UniversityLogo';
import { getUniversityInfo } from '../data/universityInfo';
import { isDepartmentMatch } from '../data/initialData';

interface HomeViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onSearch: (query: string) => void;
}

const FEATURED_UNIVERSITIES = [
  'University of Dhaka',
  'Bangladesh University of Engineering & Technology',
  'North South University',
  'BRAC University',
  'Jahangirnagar University',
  'University of Rajshahi',
  'University of Chittagong',
  'Shahjalal University of Science & Technology',
  'Khulna University of Engineering & Technology',
  'Rajshahi University of Engineering & Technology',
  'American International University-Bangladesh',
  'Bangladesh University of Professionals',
  'East West University',
  'United International University',
  'Ahsanullah University of Science and Technology',
  'Daffodil International University',
];

const SPOTLIGHT = [
  { dept: 'Computer Science and Engineering', title: 'Computer Science and Engineering', note: 'First class graduated in 1994' },
  { dept: 'Electrical & Electronic Engineering', title: 'Electrical and Electronic Engineering', note: 'Began as Applied Physics in 1965' },
];

export const HomeView: React.FC<HomeViewProps> = ({ onNavigate, onSearch }) => {
  const { currentUser, userProfile } = useAuth();
  const { alumni, batches, stats } = useData();
  const { items: headlines, loading } = useHeadlines();

  const approved = useMemo(() => alumni.filter((a) => a.status === 'APPROVED'), [alumni]);

  const countries = useMemo(() => {
    const counts = new Map<string, number>();
    approved.forEach((a) => a.country && counts.set(a.country, (counts.get(a.country) || 0) + 1));
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [approved]);
  const mostInCountry = countries.find(([name]) => name !== 'Bangladesh')?.[1] || 1;

  return (
    <div className="pb-8">
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 sm:pt-16 pb-14 sm:pb-20 grid lg:grid-cols-2 gap-12 lg:gap-10 items-start">
        <div>
          <h1 className="display text-5xl sm:text-6xl xl:text-7xl font-extrabold tracking-tight leading-[1.0] navy">
            Your batchmates are out there.
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-slate-600 max-w-lg">
            See where graduates of your university work and live today, and reconnect with the people you studied with.
          </p>
          {currentUser ? (
            <div className="card mt-8 p-6 max-w-xl">
              <p className="text-base text-slate-700">
                Welcome back, <b className="navy">{userProfile?.name || 'friend'}</b>. Keep your job and city up to date so batchmates can find you.
              </p>
              <button type="button" onClick={() => onNavigate('account', { tab: 'overview' })} className="btn btn-primary mt-5">
                Open my profile <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <BatchFinder onNavigate={onNavigate} />
          )}
        </div>
        <PeopleWall onNavigate={onNavigate} />
      </section>

      <section className="bg-navy text-white">
        <dl className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12 grid grid-cols-2 md:grid-cols-4 gap-8">
          {[
            ['Graduates', stats.totalAlumni],
            ['Universities', stats.totalUniversities],
            ['Batches', batches.length],
            ['Countries', stats.totalCountries],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-base text-white/70">{label}</dt>
              <dd className="display text-4xl sm:text-5xl font-extrabold tracking-tight">{Number(value).toLocaleString()}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-16 sm:pt-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="section-title">Find your university</h2>
          <button type="button" onClick={() => onNavigate('universities')} className="link-more">
            All {stats.totalUniversities} universities
          </button>
        </div>
        <ul className="mt-8 grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-x-3 gap-y-7">
          {FEATURED_UNIVERSITIES.map((name) => (
            <li key={name}>
              <button
                type="button"
                title={name}
                onClick={() => onNavigate('universityDetail', { name })}
                className="group w-full flex flex-col items-center gap-2.5 cursor-pointer"
              >
                <UniversityLogo name={name} size="lg" className="transition-transform group-hover:-translate-y-1" />
                <span className="text-sm font-semibold text-slate-700 group-hover:text-blue-700">{getUniversityInfo(name)?.short || name}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-20 grid lg:grid-cols-2 gap-5">
        {SPOTLIGHT.map(({ dept, title, note }) => {
          const people = approved.filter((a) => a.university === 'University of Dhaka' && isDepartmentMatch(a.department, dept));
          return (
            <button
              key={dept}
              type="button"
              onClick={() => onNavigate('departmentProfile', { dept, uni: 'University of Dhaka' })}
              className="group rounded-3xl bg-blue-50 hover:bg-blue-100 transition-colors p-6 sm:p-8 text-left cursor-pointer flex flex-col justify-between gap-10"
            >
              <span className="flex items-start gap-4">
                <UniversityLogo name="University of Dhaka" size="md" />
                <span>
                  <span className="display block text-2xl sm:text-3xl font-bold navy leading-tight">{title}</span>
                  <span className="block text-base text-slate-600 mt-1">University of Dhaka. {note}.</span>
                </span>
              </span>
              <span className="flex items-center justify-between text-base font-semibold text-blue-700">
                Meet {people.length} graduates
                <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
              </span>
            </button>
          );
        })}
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-20 grid lg:grid-cols-5 gap-12">
        <div className="lg:col-span-3">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="section-title">Campus news</h2>
            <button type="button" onClick={() => onNavigate('news')} className="link-more">All news</button>
          </div>
          <div className="mt-4 divide-y divide-slate-200">
            {headlines.slice(0, 5).map((item) => <HeadlineRow key={item.url} item={item} />)}
            {!loading && headlines.length === 0 && <p className="py-6 text-base text-slate-500">No headlines right now. Please check again later.</p>}
            {loading && [0, 1, 2].map((i) => <div key={i} className="my-4 h-14 rounded-xl bg-slate-100 animate-pulse" />)}
          </div>
        </div>
        <div className="lg:col-span-2">
          <h2 className="section-title">Graduates abroad</h2>
          <ul className="mt-6 space-y-3">
            {countries.filter(([name]) => name !== 'Bangladesh').slice(0, 7).map(([name, count]) => (
              <li key={name}>
                <button type="button" onClick={() => onSearch(name)} className="group w-full text-left cursor-pointer">
                  <span className="flex justify-between text-base">
                    <span className="font-semibold text-slate-800 group-hover:text-blue-700">{name}</span>
                    <span className="text-slate-500">{count}</span>
                  </span>
                  <span className="block h-1.5 mt-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <span className="block h-full rounded-full bg-blue-600" style={{ width: `${Math.max(4, (count / mostInCountry) * 100)}%` }} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
};
