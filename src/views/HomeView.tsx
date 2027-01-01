import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { BatchSeats } from '../components/member/BatchSeats';
import { CommunityTiles } from '../components/community/CommunityTiles';
import { CampusOrbit } from '../components/CampusOrbit';
import { CardScene } from '../components/CardScene';
import { BatchFinder } from '../components/BatchFinder';
import { CapToss } from '../motion/CapToss';
import { CountUp } from '../motion/CountUp';

interface HomeViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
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

export const HomeView: React.FC<HomeViewProps> = ({ onNavigate }) => {
  const { currentUser, userProfile, loading } = useAuth();
  const { alumni, stats } = useData();

  // The hero is often taller than the screen. It stops moving only when its end has been seen.
  const hero = useRef<HTMLElement>(null);
  useEffect(() => {
    const box = hero.current;
    if (!box) return;
    const place = () => box.style.setProperty('--stop', `${Math.min(0, window.innerHeight - box.offsetHeight)}px`);
    place();
    const watcher = new ResizeObserver(place);
    watcher.observe(box);
    window.addEventListener('resize', place);
    return () => { watcher.disconnect(); window.removeEventListener('resize', place); };
  }, []);

  // It takes a moment to know who is there. Someone who was signed in last time is not shown the visitor's page meanwhile.
  const [wasSignedIn] = useState(() => { try { return localStorage.getItem('was-signed-in') === '1'; } catch { return false; } });
  useEffect(() => {
    if (loading) return;
    try { if (currentUser) localStorage.setItem('was-signed-in', '1'); else localStorage.removeItem('was-signed-in'); } catch { /* the page is right a moment later */ }
  }, [loading, currentUser]);
  const isVisitor = !currentUser && !(loading && wasSignedIn);

  const isMember = Boolean(currentUser && userProfile?.university && userProfile.department);

  const approved = useMemo(() => alumni.filter((a) => a.status === 'APPROVED'), [alumni]);

  const countries = useMemo(() => new Set(approved.map((a) => a.country).filter(Boolean)).size, [approved]);

  return (
    <div className="home-depth">
      <section ref={hero} className="home-hero bg-blue-700 text-white">
        <CapToss />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-10 sm:py-16 grid grid-cols-1 lg:grid-cols-2 gap-10 sm:gap-12 lg:gap-16 items-center">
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
              <BatchSeats onNavigate={onNavigate} className="mt-7 max-w-xl" onMore={() => onNavigate('my-batch')} />
            ) : currentUser ? (
              <div className="mt-8">
                <p className="text-lg">Welcome back, <b>{userProfile?.name || 'friend'}</b>.</p>
                <button type="button" onClick={() => onNavigate('account', { tab: 'overview' })} className="btn btn-join mt-4">
                  Open my profile <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <>
                <BatchFinder onNavigate={onNavigate} />
                <button type="button" onClick={() => onNavigate('why', { lang: 'en' })} className="mt-3 flex items-center gap-2 min-h-11 text-base font-semibold hover:underline underline-offset-4 cursor-pointer">Why should I join? <ArrowRight className="w-4 h-4" /></button>
              </>
            )}
          </div>

          {/* On a phone a visitor meets their own university first. Members go straight to their batch. */}
          <div className={isVisitor ? 'max-lg:order-first' : ''}>
            <h2 className={`display font-bold text-center ${isVisitor ? 'text-[clamp(1.625rem,8.2vw,2.5rem)] leading-tight lg:text-2xl' : 'text-2xl'}`}>Which one is yours?</h2>
            {isVisitor && <p className="lg:hidden mt-1 mb-2 text-center text-[1.0625rem] text-white/85">Tap it and see who is already there.</p>}
            <CampusOrbit
              universities={FEATURED_UNIVERSITIES}
              totals={[
                { value: stats.totalUniversities, label: 'universities' },
                { value: approved.length, label: 'graduates' },
                { value: countries, label: 'countries' },
              ]}
              onOpen={(name) => onNavigate('universityDetail', { name })}
            />
            <button type="button" onClick={() => onNavigate('universities')} className="mt-3 mx-auto flex items-center gap-2 min-h-11 text-base font-semibold hover:underline underline-offset-4 cursor-pointer">
              <span>See all <CountUp value={stats.totalUniversities} /> universities</span> <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      <div className="home-over">
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20">
        <h2 className="section-title">What you can do here</h2>
        <div className="do-stack mt-5 md:mt-8">
          {([
            { title: 'Find your batchmates', text: 'Search by university, department and year, and send a request to connect.', action: 'Search graduates', page: 'alumni', scene: 'find' },
            { title: 'Guide a junior', text: 'Say you are open to mentoring, and students can ask you about careers and study abroad.', action: 'Open mentoring', page: 'network', scene: 'guide' },
            { title: 'See where a degree leads', text: 'Look at the jobs, companies and countries graduates of each department reached.', action: 'View careers', page: 'analytics', scene: 'lead' },
          ] as const).map((item) => (
            <button key={item.page} type="button" data-arrive onClick={() => onNavigate(item.page)} className={`do-card do-${item.scene} lit-edge`}>
              <CardScene kind={item.scene} />
              <span className="display block text-2xl font-bold leading-tight">{item.title}</span>
              <span className="block mt-2 text-base leading-relaxed opacity-90">{item.text}</span>
              <span className="do-go">{item.action} <ArrowRight className="w-5 h-5" /></span>
            </button>
          ))}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20">
        <h2 className="section-title">The people are still here</h2>
        <div className="mt-5 sm:mt-8"><CommunityTiles onNavigate={onNavigate} /></div>
      </section>
      </div>
    </div>
  );
};
