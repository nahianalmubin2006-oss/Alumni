import React, { useEffect, useState } from 'react';
import { CommunityTiles } from '../components/community/CommunityTiles';
import { By, shortName } from '../components/community/Pieces';
import { loadEntries } from '../community/store';
import { isOver, whenText, type Entry } from '../community/types';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';

interface CommunityViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
}

const LISTS = [['events', 'Coming up', 12], ['jobs', 'New jobs', 6], ['questions', 'Lately asked', 3]] as const;

/** The front door of everything members do for each other. */
export const CommunityView: React.FC<CommunityViewProps> = ({ onNavigate }) => {
  const { currentUser } = useAuth();
  const { connectionRequests, mentorshipRequests } = useData();
  const [latest, setLatest] = useState<Record<string, Entry[]>>({});
  useEffect(() => {
    let left = false;
    LISTS.forEach(([kind, , size]) => loadEntries(kind, {}, size).then((list) => {
      const open = list.filter((entry) => !isOver(entry) && !entry.closed);
      if (kind === 'events') open.sort((a, b) => (a.startsAt || '').localeCompare(b.startsAt || ''));
      if (!left) setLatest((now) => ({ ...now, [kind]: open.slice(0, 3) }));
    }, () => undefined));
    return () => { left = true; };
  }, []);
  const uid = currentUser?.uid;
  const waiting = uid ? connectionRequests.filter((r) => r.recipientId === uid && r.status === 'PENDING').length + mentorshipRequests.filter((r) => r.mentorId === uid && r.status === 'PENDING').length : 0;
  const filled = LISTS.filter(([kind]) => latest[kind]?.length);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 sm:py-12">
      <header className="phone-band page-head [--page-top:1.75rem]">
        <h1 className="display text-4xl sm:text-6xl font-extrabold leading-[1.04] navy text-balance">You left campus. Its people are still here.</h1>
        <p className="mt-4 text-lg text-slate-600 max-w-xl">Meet them, ask them, hire them, or just laugh about the old days.</p>
      </header>
      <div className="mt-6 sm:mt-10"><CommunityTiles onNavigate={onNavigate} waiting={waiting} /></div>
      {filled.length > 0 && (
        <div className="mt-12 grid lg:grid-cols-3 gap-5">
          {filled.map(([kind, title]) => (
            <section key={kind} className="card p-5 sm:p-6">
              <div className="flex items-baseline justify-between gap-3"><h2 className="display text-2xl font-bold navy">{title}</h2><button type="button" onClick={() => onNavigate(kind)} className="link-more">See all</button></div>
              <ul className="mt-3 divide-y divide-slate-200">
                {latest[kind].map((entry) => (
                  <li key={entry.id} className="py-4">
                    <button type="button" onClick={() => onNavigate(kind, { id: entry.id })} className="entry-title text-left text-lg font-bold navy leading-snug">{entry.title}</button>
                    <p className="mt-0.5 mb-2.5 text-base text-slate-600">{kind === 'events' ? [whenText(entry.startsAt), entry.isOnline ? 'online' : entry.place].filter(Boolean).join(', ') : kind === 'jobs' ? [entry.company, entry.place].filter(Boolean).join(', ') : entry.answeredBy.length ? `${entry.answeredBy.length} answered` : `Waiting for an answer from ${shortName(entry.authorUniversity)}`}</p>
                    <By entry={entry} onNavigate={onNavigate} small />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
