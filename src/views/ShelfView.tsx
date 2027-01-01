import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Plus, Search } from 'lucide-react';
import { AutoMore } from '../components/AutoMore';
import { EntryCard } from '../components/community/Cards';
import { Compose } from '../components/community/Compose';
import { KindArt } from '../components/community/KindArt';
import { shortName } from '../components/community/Pieces';
import { useGate } from '../components/community/useGate';
import { rememberPlace } from '../community/comeBack';
import { loadEntries, loadOne, loadWaiting } from '../community/store';
import { isOver, JOB_TYPES, TOPICS, WAITS, type Entry, type Kind } from '../community/types';
import { useAuth } from '../context/AuthContext';

interface ShelfViewProps {
  kind: Kind;
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
  pageParams: Record<string, string>;
}

const WORDS: Record<Kind, { title: string; text: string; add: string; all: string; empty: string; emptyText: string; starts: string[] }> = {
  events: {
    title: 'Meet again', text: 'Reunions, talks and small get-togethers. One link brings your whole batch.', add: 'Plan something', all: 'All events',
    empty: 'Nothing is planned yet', emptyText: 'Somebody always has to go first. Pick one and change it as you like.', starts: ['Batch reunion', 'Coffee and talk', 'Iftar together', 'Career talk'],
  },
  jobs: {
    title: 'Open a door for someone', text: 'Jobs from people who studied where you did, and who can put in a word.', add: 'Share a job', all: 'All jobs',
    empty: 'No open jobs right now', emptyText: 'Is your office looking for someone? A junior from your campus would be glad to know.', starts: [],
  },
  questions: {
    title: 'Ask someone who knows', text: 'Somebody from your campus has already been through it.', add: 'Ask a question', all: 'All questions',
    empty: 'Be the first to ask', emptyText: 'Good questions are short. Start with one of these, or write your own.',
    starts: ['How do I apply for a master’s abroad?', 'Is a job better than BCS preparation after graduation?', 'How did you find your first job?'],
  },
  memories: {
    title: 'Remember when?', text: 'Old photos and small stories from campus. Only members see them.', add: 'Add a memory', all: 'The whole wall',
    empty: 'This wall is still empty', emptyText: 'There is a photo in your phone that your friends have not seen for years.',
    starts: ['The night before the last exam', 'Our favourite tea stall', 'First day on campus'],
  },
};

const PAGE: Record<Kind, number> = { events: 40, jobs: 40, questions: 20, memories: 9 };

/** Events, jobs, questions and memories: the same shelf with different things on it. */
export const ShelfView: React.FC<ShelfViewProps> = ({ kind, onNavigate, pageParams }) => {
  const { currentUser, userProfile, loading: signingIn } = useAuth();
  const words = WORDS[kind];
  const { id } = pageParams;
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [waiting, setWaiting] = useState<Entry[]>([]);
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [composing, setComposing] = useState<Partial<Entry> | null>(null);
  const [sent, setSent] = useState(false);
  const [choice, setChoice] = useState('');
  const [query, setQuery] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const [circle, setCircle] = useState<'batch' | 'campus' | 'all'>('all');
  const { pass, gate } = useGate(onNavigate, kind, id);
  const uid = currentUser?.uid;
  const locked = kind === 'memories' && !signingIn && !currentUser;
  const year = userProfile?.profileType === 'Alumni' ? userProfile.graduationYear || '' : '';

  const filters = useMemo((): Record<string, string> => {
    if (kind !== 'memories' || circle === 'all' || !userProfile?.university) return {};
    return { authorUniversity: userProfile.university, ...(circle === 'batch' ? { authorDepartment: userProfile.department || '', authorYear: year } : {}) };
  }, [kind, circle, userProfile?.university, userProfile?.department, year]);

  useEffect(() => {
    if (kind === 'memories' && (signingIn || !uid)) return;
    let left = false;
    setEntries(null);
    setFailed(false);
    const load = id ? loadOne(kind, id).then((one) => (one ? [one] : [])) : loadEntries(kind, filters, PAGE[kind]);
    load.then((list) => {
      if (left) return;
      setEntries(list);
      setMore(!id && list.length === PAGE[kind]);
    }, (error) => {
      if (left) return;
      console.warn('The list did not load:', error);
      setEntries([]);
      // An entry that is not shown any more looks the same as one that is not there.
      setFailed(!id);
    });
    return () => { left = true; };
  }, [kind, id, uid, signingIn, filters]);

  useEffect(() => {
    setWaiting([]);
    if (!uid || id || !WAITS(kind)) return;
    let left = false;
    loadWaiting(kind, uid).then((list) => !left && setWaiting(list), () => undefined);
    return () => { left = true; };
  }, [kind, uid, id]);

  const loadMore = async () => {
    const last = entries?.[entries.length - 1];
    if (!last) return;
    setMore(false);
    const next = await loadEntries(kind, filters, PAGE[kind], last.id).catch(() => []);
    setEntries((now) => [...(now || []), ...next.filter((one) => !now?.some((old) => old.id === one.id))]);
    setMore(next.length === PAGE[kind]);
  };

  const start = async (draft: Partial<Entry> = {}) => {
    setSent(false);
    if (await pass()) setComposing(draft);
  };
  const change = (entry: Entry) => {
    setEntries((now) => now?.map((one) => (one.id === entry.id ? entry : one)) || now);
    setWaiting((now) => now.map((one) => (one.id === entry.id ? entry : one)));
  };
  const gone = (entry: Entry) => {
    setEntries((now) => now?.filter((one) => one.id !== entry.id) || now);
    setWaiting((now) => now.filter((one) => one.id !== entry.id));
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (entries || []).filter((entry) => {
      if (id) return true;
      if (mineOnly && entry.authorUniversity !== userProfile?.university) return false;
      if (q && ![entry.title, entry.text, entry.company, entry.place, entry.authorUniversity, shortName(entry.authorUniversity)].join(' ').toLowerCase().includes(q)) return false;
      if (kind === 'events') return isOver(entry) === (choice === 'past');
      if (kind === 'jobs') return !isOver(entry) && (!choice || entry.jobType === choice);
      if (kind === 'questions') return !choice || (choice === 'open' ? entry.answeredBy.length === 0 : entry.topic === choice);
      return true;
    });
    if (kind !== 'events' || id) return list;
    return list.sort((a, b) => (a.startsAt || '').localeCompare(b.startsAt || '') * (choice === 'past' ? -1 : 1));
  }, [entries, id, mineOnly, query, kind, choice, userProfile?.university]);

  const card = (entry: Entry, alone = false) => <EntryCard entry={entry} alone={alone} onNavigate={onNavigate} pass={pass} onChange={change} onGone={() => (alone ? onNavigate(kind) : gone(entry))} />;
  const loadingCards = <div className="shelf-list">{[0, 1, 2].map((i) => <div key={i} className="h-52 rounded-3xl bg-slate-100 animate-pulse" />)}</div>;

  if (id) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-7 sm:py-12">
        <button type="button" onClick={() => onNavigate(kind)} className="back-link mb-5"><ArrowLeft className="w-4 h-4" /> {words.all}</button>
        {entries === null && !locked ? loadingCards : shown[0] ? <div key={shown[0].id}>{card(shown[0], true)}</div> : (
          <div className="card p-8 text-center"><h1 className="display text-2xl font-bold navy">This is not here any more</h1><p className="mt-2 text-lg text-slate-600">It may have been taken down, or the link is not complete.</p><button type="button" onClick={() => onNavigate(kind)} className="btn btn-primary mt-5">{words.all}</button></div>
        )}
        {!currentUser && !signingIn && shown[0] && (
          <div className="join-strip"><p><b className="display block text-xl">This is where your batch meets</b>Join once, and your friends can find you here.</p><button type="button" onClick={() => { rememberPlace(kind, id); onNavigate('account', { mode: 'signup' }); }} className="btn btn-join">Join</button></div>
        )}
        {gate}
      </div>
    );
  }

  return (
    <>
      <section className={`shelf-hero shelf-${kind}`}>
        <div className="max-w-6xl mx-auto px-5 sm:px-6 shelf-hero-in">
          <div>
            <button type="button" onClick={() => onNavigate('community')} className="shelf-back"><ArrowLeft className="w-4 h-4" /> Community</button>
            <h1 className="display text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.04] text-balance">{words.title}</h1>
            <p className="mt-3 text-base sm:text-lg max-w-md opacity-90">{words.text}</p>
            <button type="button" onClick={() => void start()} className="btn shelf-add mt-5"><Plus className="w-5 h-5" /> {words.add}</button>
          </div>
          <KindArt kind={kind} />
        </div>
      </section>

      <div className={`${kind === 'memories' ? 'max-w-6xl' : 'max-w-3xl'} mx-auto px-4 sm:px-6 py-6 sm:py-10`}>
        {sent && <p role="status" className="sent-note"><b>Thank you.</b> We will look at it, and you get a notification when it is online.</p>}
        {locked ? (
          <div className="card p-8 sm:p-12 text-center"><h2 className="display text-2xl sm:text-3xl font-bold navy">These are for members</h2><p className="mt-2 text-lg text-slate-600">Friends are in the photos, so we do not show them to everyone.</p><button type="button" onClick={() => void pass()} className="btn btn-join mt-5">Join to see them</button></div>
        ) : (
          <>
            <div className="shelf-tools">
              {kind === 'events' && <div className="segmented" role="group" aria-label="Which events"><button type="button" aria-pressed={choice !== 'past'} onClick={() => setChoice('')}>Coming up</button><button type="button" aria-pressed={choice === 'past'} onClick={() => setChoice('past')}>Past</button></div>}
              {kind === 'memories' && userProfile?.university && <div className="segmented" role="group" aria-label="Whose memories">{([['batch', 'My batch'], ['campus', shortName(userProfile.university)], ['all', 'Everyone']] as const).filter(([value]) => value !== 'batch' || year).map(([value, label]) => <button key={value} type="button" aria-pressed={circle === value} onClick={() => setCircle(value)}>{label}</button>)}</div>}
              {kind === 'jobs' && (entries?.length || 0) > 4 && <label className="relative block w-full"><Search aria-hidden="true" className="w-5 h-5 text-slate-500 absolute left-4 top-1/2 -translate-y-1/2" /><input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search jobs" placeholder="Job, company or city" className="account-input text-base" style={{ paddingLeft: '3rem' }} /></label>}
              {(kind === 'jobs' || kind === 'questions') && (
                <div className="shelf-chips" role="group" aria-label="Narrow it down">
                  {(kind === 'jobs' ? JOB_TYPES.map((one) => [one, one]) : [['open', 'No answer yet'], ...TOPICS.map((one) => [one, one])]).map(([value, label]) => <button key={value} type="button" aria-pressed={choice === value} onClick={() => setChoice(choice === value ? '' : value)} className="editor-chip">{label}</button>)}
                </div>
              )}
              {kind !== 'memories' && userProfile?.university && <button type="button" aria-pressed={mineOnly} onClick={() => setMineOnly(!mineOnly)} className="editor-chip">Only {shortName(userProfile.university)}</button>}
            </div>

            {waiting.length > 0 && <div className="shelf-list mb-4">{waiting.map((entry) => <div key={entry.id}>{card(entry)}</div>)}</div>}
            {entries === null ? loadingCards : shown.length > 0 ? (
              <div data-lively className={kind === 'memories' ? 'memory-wall' : 'shelf-list'}>{shown.map((entry) => <div key={entry.id} data-arrive>{card(entry)}</div>)}</div>
            ) : failed ? (
              <div className="card p-8 text-center"><h2 className="display text-2xl font-bold navy">This did not load</h2><p className="mt-2 text-lg text-slate-600">Check your connection, then open the page again.</p></div>
            ) : (entries.length > 0 && (choice || query || mineOnly)) ? (
              <div className="card p-8 text-center"><h2 className="display text-2xl font-bold navy">{choice === 'past' ? 'No past events yet' : 'Nothing like that yet'}</h2><button type="button" onClick={() => { setChoice(''); setQuery(''); setMineOnly(false); }} className="btn btn-secondary mt-4">Show everything</button></div>
            ) : (
              <div className="shelf-empty">
                <h2 className="display text-2xl sm:text-3xl font-bold navy">{choice === 'past' ? 'No past events yet' : words.empty}</h2>
                <p className="mt-2 text-lg text-slate-600 max-w-xl">{words.emptyText}</p>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  {words.starts.map((title) => <button key={title} type="button" onClick={() => void start({ title })} className="start-chip"><Plus className="w-4 h-4" /> {title}</button>)}
                  {words.starts.length === 0 && <button type="button" onClick={() => void start()} className="start-chip"><Plus className="w-4 h-4" /> {words.add}</button>}
                </div>
              </div>
            )}
            {entries && more && <AutoMore shown={entries.length} total={entries.length + 1} onMore={() => void loadMore()} />}
          </>
        )}
      </div>
      {gate}
      {composing && (
        <Compose
          kind={kind} start={composing} onClose={() => setComposing(null)}
          onDone={(entry) => {
            setComposing(null);
            if (entry.status === 'PENDING') {
              setWaiting((now) => [entry, ...now]);
              setSent(true);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            } else setEntries((now) => [entry, ...(now || [])]);
          }}
        />
      )}
    </>
  );
};
