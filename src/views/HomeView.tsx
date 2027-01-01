import React, { useMemo } from 'react';
import { ArrowRight, Handshake, Search, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { BatchSeats } from '../components/member/BatchSeats';
import { CampusFacts } from '../components/member/CampusFacts';
import { ProfileBuilder } from '../components/member/ProfileBuilder';
import { BatchFinder } from '../components/BatchFinder';
import { HeadlineRow, toFeedItem, useHeadlines } from '../components/Headlines';
import { readNewsMemory, readerFrom } from '../utils/newsMemory';
import { rankFeed } from '../utils/newsRanking';
import { CapToss } from '../motion/CapToss';
import { CountUp } from '../motion/CountUp';
import { useDrift, useSpotlight } from '../motion/motion';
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

const HEADLINE = 'Wherever life took you, your campus is here.';

const SPOTLIGHT = [
  { dept: 'Computer Science and Engineering', title: 'Computer Science and Engineering', note: 'First class graduated in 1994' },
  { dept: 'Electrical & Electronic Engineering', title: 'Electrical and Electronic Engineering', note: 'Began as Applied Physics in 1965' },
];

export const HomeView: React.FC<HomeViewProps> = ({ onNavigate, onSearch }) => {
  const { currentUser, userProfile } = useAuth();
  const { alumni, stats } = useData();
  const { items: headlines, loading } = useHeadlines();
  const picks = useMemo(
    () => rankFeed(headlines.map(toFeedItem), readerFrom(userProfile, readNewsMemory(currentUser?.uid))).slice(0, 5),
    [headlines, userProfile, currentUser?.uid]
  );

  const isMember = Boolean(currentUser && userProfile?.university && userProfile.department);
  const logoWall = useDrift<HTMLUListElement>();
  useSpotlight(logoWall);

  const approved = useMemo(() => alumni.filter((a) => a.status === 'APPROVED'), [alumni]);

  const countries = useMemo(() => {
    const counts = new Map<string, number>();
    approved.forEach((a) => a.country && counts.set(a.country, (counts.get(a.country) || 0) + 1));
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [approved]);
  const mostInCountry = countries.find(([name]) => name !== 'Bangladesh')?.[1] || 1;

  return (
    <div className="pb-8">
      <section className="home-hero bg-blue-700 text-white">
        <CapToss />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-9 pb-10 sm:py-16 grid grid-cols-1 lg:grid-cols-2 gap-10 sm:gap-12 lg:gap-16 items-center">
          <div>
            <h1 className="display text-[2.75rem] sm:text-5xl xl:text-6xl font-extrabold tracking-tight leading-[1.02] sm:leading-[1.05] text-balance">
              {HEADLINE.split(' ').map((word, index) => (
                <React.Fragment key={index}>
                  <span className="rising-word" style={{ animationDelay: `${120 + index * 75}ms` }}>{word}</span>{' '}
                </React.Fragment>
              ))}
            </h1>
            <p className="mt-4 sm:mt-5 text-[1.0625rem] sm:text-lg leading-relaxed text-white/85 max-w-xl">
              AlumniSphere brings together graduates of universities across Bangladesh. Find old friends, guide a junior, and see where a degree can lead.
            </p>
            {isMember ? (
              <BatchSeats onNavigate={onNavigate} className="mt-7 max-w-xl" />
            ) : currentUser ? (
              <div className="mt-8">
                <p className="text-lg">Welcome back, <b>{userProfile?.name || 'friend'}</b>.</p>
                <button type="button" onClick={() => onNavigate('account', { tab: 'overview' })} className="btn btn-join mt-4">
                  Open my profile <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <BatchFinder onNavigate={onNavigate} />
            )}
          </div>

          <div>
            <h2 className="display text-2xl font-bold">Which one is yours?</h2>
            <ul ref={logoWall} className="logo-wall swipe swipe-logos mt-5 sm:grid sm:grid-cols-4 sm:gap-4">
              {FEATURED_UNIVERSITIES.map((name) => (
                <li key={name}>
                  <button
                    type="button"
                    title={name}
                    aria-label={name}
                    onClick={() => onNavigate('universityDetail', { name })}
                    className="group w-full rounded-3xl sm:rounded-2xl bg-[#fff] p-4 sm:p-3.5 cursor-pointer transition-transform hover:-translate-y-1"
                  >
                    <img src={getUniversityInfo(name)?.logo} alt="" className="w-full aspect-square object-contain" />
                    <span className="block mt-2 text-center text-sm font-bold text-[#0f1a3a]">{getUniversityInfo(name)?.short}</span>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => onNavigate('universities')} className="mt-5 inline-flex items-center gap-2 text-base font-semibold hover:underline underline-offset-4 cursor-pointer">
              <span>See all <CountUp value={stats.totalUniversities} /> universities</span> <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {isMember && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 sm:pt-16 space-y-5">
          <ProfileBuilder compact />
          <CampusFacts />
        </section>
      )}

      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20">
        <h2 className="section-title">What you can do here</h2>
        <div className="mt-5 md:mt-8 grid md:grid-cols-3 gap-3 md:gap-x-10 md:gap-y-8">
          {[
            { title: 'Find your batchmates', text: 'Search by university, department and year, and send a request to connect.', action: 'Search graduates', page: 'alumni', icon: Search, tone: 'phone-card-blue' },
            { title: 'Guide a junior', text: 'Say you are open to mentoring, and students can ask you about careers and study abroad.', action: 'Open mentoring', page: 'network', icon: Handshake, tone: 'phone-card-gold' },
            { title: 'See where a degree leads', text: 'Look at the jobs, companies and countries graduates of each department reached.', action: 'View careers', page: 'analytics', icon: TrendingUp, tone: 'phone-card-navy' },
          ].map((item) => (
            <div key={item.page} className={`phone-card ${item.tone} group md:border-t-2 md:border-blue-600 md:pt-5`}>
              <item.icon aria-hidden="true" className="phone-card-icon md:hidden" />
              <h3 className="display text-xl font-bold navy">{item.title}</h3>
              <p className="mt-2 text-base text-slate-600 leading-relaxed">{item.text}</p>
              <button type="button" onClick={() => onNavigate(item.page)} className="link-more mt-4">
                {item.action} <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20 grid lg:grid-cols-2 gap-3 sm:gap-5">
        {SPOTLIGHT.map(({ dept, title, note }) => {
          const people = approved.filter((a) => a.university === 'University of Dhaka' && isDepartmentMatch(a.department, dept));
          return (
            <button
              key={dept}
              type="button"
              onClick={() => onNavigate('departmentProfile', { dept, uni: 'University of Dhaka' })}
              data-arrive className="group rounded-3xl bg-blue-50 hover:bg-blue-100 transition-colors p-5 sm:p-8 text-left cursor-pointer flex flex-col justify-between gap-6 sm:gap-10"
            >
              <span className="flex items-start gap-4">
                <UniversityLogo name="University of Dhaka" size="md" />
                <span>
                  <span className="display block text-xl sm:text-3xl font-bold navy leading-tight">{title}</span>
                  <span className="block text-base text-slate-600 mt-1">University of Dhaka. {note}.</span>
                </span>
              </span>
              <span className="flex items-center justify-between text-base font-semibold text-blue-700">
                <span>Meet <CountUp value={people.length} /> graduates</span>
                <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1" />
              </span>
            </button>
          );
        })}
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 sm:pt-20 grid lg:grid-cols-5 gap-12">
        <div className="lg:col-span-3">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="section-title">Campus news</h2>
            <button type="button" onClick={() => onNavigate('news')} className="link-more">All news</button>
          </div>
          <div className="mt-4 divide-y divide-slate-200">
            {picks.map(({ item, reason }) => <HeadlineRow key={item.id} item={item} reason={reason} />)}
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
                    <span data-grow className="block h-full origin-left rounded-full bg-blue-600" style={{ width: `${Math.max(4, (count / mostInCountry) * 100)}%` }} />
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
