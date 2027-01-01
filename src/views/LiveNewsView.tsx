import React, { useEffect, useMemo, useState } from 'react';
import { PenLine, Search } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { NewsArticle, NewsCategory } from '../types';
import { toFeedItem, useHeadlines } from '../components/Headlines';
import { NewsCard, TOPIC_ICONS, shortName } from '../components/NewsCard';
import { AutoMore } from '../components/AutoMore';
import { SearchSelect } from '../components/SearchSelect';
import { UniversityLogo } from '../components/UniversityLogo';
import { HAS_SERVER } from '../hosting';
import { readerFrom, useNewsMemory } from '../utils/newsMemory';
import { TOPICS, rankFeed, topicOf, universityOf, type FeedItem, type RankedItem, type Topic } from '../utils/newsRanking';

interface LiveNewsViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
}

const CATEGORIES: NewsCategory[] = [
  'Alumni special achievements',
  'Alumni achievements',
  'University announcements',
  'Department announcements',
  'Research',
  'Scholarships',
  'Jobs',
  'Events',
  'General education news',
];

const PAGE_SIZE = 12;
const DEFAULT_IMAGE_HOST = 'images.unsplash.com';

export const LiveNewsView: React.FC<LiveNewsViewProps> = ({ onNavigate }) => {
  const { news, createNewsArticle, deleteNewsArticle, canUserManageArticle, universities } = useData();
  const { currentUser, userProfile } = useAuth();

  const [university, setUniversity] = useState('');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'For you' | 'Latest' | 'Saved'>('For you');
  const [topic, setTopic] = useState<Topic | ''>('');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const { memory, change, forget } = useNewsMemory(currentUser?.uid);
  const reader = readerFrom(userProfile, memory);
  const { items, live, loading } = useHeadlines();
  // The reader's own university gets a search of its own, which finds more than the general one.
  const { items: mine } = useHeadlines(university || reader.university);

  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState<NewsCategory>('Alumni special achievements');
  const [newSummary, setNewSummary] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newUniversity, setNewUniversity] = useState(userProfile?.university || '');
  const [newDepartment, setNewDepartment] = useState(userProfile?.department || '');
  const [newPrizeName, setNewPrizeName] = useState('');
  const [newSourceUrl, setNewSourceUrl] = useState('');

  const [articleToDelete, setArticleToDelete] = useState<NewsArticle | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  const universityNames = useMemo(() => Array.from(new Set(universities.map((u) => u.name))).sort(), [universities]);

  // Machine-written stories cannot be checked, so only stories written by people are listed.
  const stories = useMemo(
    () => news.filter((n) => n.status === 'PUBLISHED' && !n.isAiGenerated && !['ai-news-bot', 'admin-system'].includes(n.authorId)),
    [news]
  );
  const everything = useMemo(() => {
    const unique = new Map<string, FeedItem>();
    stories.forEach((story) => unique.set(story.id, {
      id: story.id,
      storyId: story.id,
      title: story.title,
      summary: story.summary,
      source: story.authorName,
      publishedAt: story.publishedAt || story.createdAt,
      university: story.university || undefined,
      department: story.department || undefined,
      category: story.category,
      imageUrl: story.imageUrl && !story.imageUrl.includes(DEFAULT_IMAGE_HOST) ? story.imageUrl : undefined,
    }));
    [...items, ...mine].map(toFeedItem).forEach((item) => unique.has(item.id) || unique.set(item.id, item));
    return [...unique.values()];
  }, [items, mine, stories]);

  // The order is settled once per visit. Opening or hiding a story must not move the others about.
  const [habits, setHabits] = useState(memory);
  const [since] = useState(memory.lastVisit);
  const ranked = useMemo(() => {
    const before = everything.filter((item) => !habits.hidden.includes(item.id));
    return rankFeed(before, readerFrom(userProfile, { ...habits, university: memory.university }));
  }, [everything, habits, userProfile, memory.university]);

  const query = search.trim().toLowerCase();
  const inUniversity = (item: FeedItem) => !university || universityOf(item)?.toLowerCase() === university.toLowerCase();
  const source = tab === 'Saved'
    ? memory.saved.map((item) => ({ item, topic: topicOf(item) }))
    : tab === 'Latest' ? [...ranked].sort((a, b) => b.item.publishedAt.localeCompare(a.item.publishedAt)) : ranked;
  const list: RankedItem[] = source.filter(({ item, topic: itemTopic }) =>
    (!topic || itemTopic === topic) && inUniversity(item)
    && (!query || [item.title, item.source, item.summary, universityOf(item)].join(' ').toLowerCase().includes(query)));
  const shown = list.slice(0, visible);
  const filtered = Boolean(university || query || topic);

  // A coloured headline now and then, never on ordinary campus news, which may be sad.
  const features = new Set<string>();
  let plain = 2;
  list.forEach(({ item, topic: itemTopic }) => {
    plain += 1;
    if (plain < 3 || itemTopic === 'Campus' || item.imageUrl) return;
    features.add(item.id);
    plain = 0;
  });

  const topicCounts = new Set<Topic>(ranked.map((entry) => entry.topic));
  const inTheNews = useMemo(() => {
    const counts = new Map<string, number>();
    everything.forEach((item) => {
      const name = universityOf(item);
      if (name) counts.set(name, (counts.get(name) || 0) + 1);
    });
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [everything]);

  // "New" means newer than the visit before this one.
  useEffect(() => {
    change((m) => ({ ...m, lastVisit: new Date().toISOString() }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid]);

  const count = (values: Partial<Record<Topic, number>>, name: Topic, by: number) => ({ ...values, [name]: Math.max(0, (values[name] || 0) + by) });
  const open = ({ item, topic: itemTopic }: RankedItem) => {
    change((m) => m.opened.includes(item.id) ? m : { ...m, opened: [...m.opened, item.id], topics: count(m.topics, itemTopic, 1) });
    if (item.storyId) onNavigate('newsDetail', { id: item.storyId });
  };
  const toggleSaved = ({ item }: RankedItem) => change((m) => ({
    ...m,
    saved: m.saved.some((other) => other.id === item.id) ? m.saved.filter((other) => other.id !== item.id) : [item, ...m.saved],
  }));
  const hide = ({ item, topic: itemTopic }: RankedItem) => change((m) => ({ ...m, hidden: [...m.hidden, item.id], lessOf: count(m.lessOf, itemTopic, 1) }));
  const unhide = ({ item, topic: itemTopic }: RankedItem) => change((m) => ({ ...m, hidden: m.hidden.filter((id) => id !== item.id), lessOf: count(m.lessOf, itemTopic, -1) }));
  const deletable = ({ item }: RankedItem) => {
    const story = item.storyId && stories.find((n) => n.id === item.storyId);
    return story && canUserManageArticle(story) ? () => setArticleToDelete(story) : undefined;
  };
  const pickUniversity = (name: string) => change((m) => ({ ...m, university: name || undefined }));
  const clearFilters = () => { setUniversity(''); setSearch(''); setTopic(''); };
  const startOver = () => {
    forget();
    setHabits({ topics: {}, lessOf: {}, opened: [], hidden: [], saved: [] });
  };
  const hasHabits = memory.opened.length + memory.hidden.length > 0;
  const explanation = reader.university
    ? `News about ${shortName(reader.university)}${reader.department ? ` and ${reader.department}` : ''} comes first, then universities you follow and topics you read. Every fourth story or so comes from somewhere else.`
    : 'Newer stories, achievements and useful news come first. Choose your university and its news moves to the top.';

  const handleSubmitNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setSubmitting(true);
    try {
      await createNewsArticle({
        title: newTitle.trim(),
        category: newCategory,
        summary: newSummary.trim(),
        content: newContent.trim(),
        imageUrl: '',
        university: newUniversity,
        department: newDepartment,
        alumniPrizeName: newPrizeName.trim() || undefined,
        isHotTopic: false,
        sourceUrl: newSourceUrl.trim() || undefined,
        authorId: currentUser.uid,
        authorName: userProfile?.name || 'Member',
        status: 'PENDING_APPROVAL',
        isPermanent: false,
        views: 0,
      });
      setShowSubmitModal(false);
      [setNewTitle, setNewSummary, setNewContent, setNewPrizeName, setNewSourceUrl].forEach((reset) => reset(''));
      setFeedback('Thank you. An administrator will read your story before it appears here.');
    } catch {
      setFeedback('Your story could not be sent. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!articleToDelete) return;
    await deleteNewsArticle(articleToDelete.id, deleteReason || 'Deleted by administrator');
    setArticleToDelete(null);
    setDeleteReason('');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="phone-band flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="page-title">Campus news</h1>
          <p className="mt-3 text-lg text-slate-600 max-w-xl">
            {live ? `Headlines from Bangladeshi news sites, refreshed ${HAS_SERVER ? 'every 30 minutes' : 'every day'}.` : 'Recent stories about Bangladeshi universities and their graduates.'}
          </p>
        </div>
        <button type="button" onClick={() => (currentUser ? setShowSubmitModal(true) : onNavigate('account', { mode: 'login' }))} className="btn btn-primary">
          <PenLine className="w-4 h-4" /> Share your news
        </button>
      </div>

      {feedback && <p role="status" className="mt-6 rounded-2xl bg-blue-50 text-blue-800 font-semibold px-5 py-4">{feedback}</p>}

      <div className="mt-8 lg:mt-10 grid lg:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] gap-5 lg:gap-12 justify-center">
        <div className="min-w-0">
          <div className="segmented" role="group" aria-label="Order of the news">
            {(['For you', 'Latest', 'Saved'] as const).map((name) => (
              <button key={name} type="button" aria-pressed={tab === name} onClick={() => { setTab(name); setVisible(PAGE_SIZE); }}>
                {name}{name === 'Saved' && memory.saved.length > 0 ? ` (${memory.saved.length})` : ''}
              </button>
            ))}
          </div>

          <div className="news-topics" role="group" aria-label="Topic">
            {TOPICS.filter((name) => topicCounts.has(name)).map((name) => {
              const Icon = TOPIC_ICONS[name];
              return (
                <button key={name} type="button" aria-pressed={topic === name} onClick={() => { setTopic(topic === name ? '' : name); setVisible(PAGE_SIZE); }}>
                  <Icon className="w-4 h-4" /> {name}
                </button>
              );
            })}
          </div>

          {tab === 'For you' && !reader.university && !university && !loading && (
            <div className="news-pick">
              <p className="display text-xl font-bold">Which university is yours?</p>
              <p className="mt-1 text-base opacity-85">Its news will come first. The choice stays on this device.</p>
              <div className="mt-4 text-[#0f1a3a]"><SearchSelect kind="university" label="Your university" value="" options={universityNames} onChange={pickUniversity} /></div>
            </div>
          )}

          {loading ? (
            <div className="mt-5 space-y-5">{[0, 1, 2].map((i) => <div key={i} className="h-44 rounded-3xl bg-slate-100 animate-pulse" />)}</div>
          ) : shown.length > 0 ? (
            <div className="mt-5 space-y-5">
              {shown.map((entry) => (
                memory.hidden.includes(entry.item.id) ? (
                  <p key={entry.item.id} role="status" className="rounded-2xl bg-slate-100 text-slate-600 px-5 py-4 flex items-center justify-between gap-4">
                    <span>Hidden. You will see less {entry.topic.toLowerCase()} next time.</span>
                    <button type="button" onClick={() => unhide(entry)} className="link-more">Undo</button>
                  </p>
                ) : (
                  <NewsCard
                    key={entry.item.id}
                    entry={tab === 'For you' ? entry : { ...entry, reason: undefined }}
                    feature={features.has(entry.item.id)}
                    isNew={Boolean(since && entry.item.publishedAt > since)}
                    saved={memory.saved.some((item) => item.id === entry.item.id)}
                    onOpen={() => open(entry)}
                    onSave={() => toggleSaved(entry)}
                    onHide={() => hide(entry)}
                    onDelete={deletable(entry)}
                  />
                )
              ))}
              <AutoMore shown={shown.length} total={list.length} onMore={() => setVisible((v) => v + PAGE_SIZE)} />
              {list.length <= visible && (
                <p className="py-4 text-center text-base text-slate-500">{tab === 'Saved' ? 'These are all your saved stories.' : 'You are all caught up.'}</p>
              )}
            </div>
          ) : (
            <p className="mt-8 text-base text-slate-600">
              {tab === 'Saved' && !filtered ? 'Tap Save on a story and it will wait for you here.' : 'No stories match this.'}
              {filtered && <button type="button" onClick={clearFilters} className="ml-2 link-more">Show all news</button>}
            </p>
          )}
        </div>

        <aside className="news-side">
          <div className="lg:sticky lg:top-24 lg:space-y-8">
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
              <label className="relative block">
                <span className="sr-only">Search headlines</span>
                <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search" aria-label="Search headlines" className="account-input account-input-icon" />
              </label>
              <SearchSelect kind="university" label="Show one university" value={university} options={universityNames} onChange={setUniversity} emptyOption="All universities" />
            </div>

            {inTheNews.length > 1 && (
              <div className="max-lg:hidden">
                <h2 className="text-lg font-bold navy">Most in the news</h2>
                <ul className="mt-3 space-y-1">
                  {inTheNews.map(([name, count]) => (
                    <li key={name}>
                      <button type="button" aria-pressed={university === name} onClick={() => setUniversity(university === name ? '' : name)} className="news-side-row">
                        <UniversityLogo name={name} size="sm" />
                        <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                        <span className="text-sm text-slate-500">{count}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="max-lg:hidden text-sm text-slate-500 leading-relaxed">
              <h2 className="text-lg font-bold navy">How your feed is ordered</h2>
              <p className="mt-2">{explanation}</p>
              <p className="mt-2">What you open, save and hide stays on this device.</p>
              <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                {!userProfile?.university && memory.university && <button type="button" onClick={() => pickUniversity('')} className="link-more">Change university</button>}
                {hasHabits && <button type="button" onClick={startOver} className="link-more">Start over</button>}
              </p>
            </div>
          </div>
        </aside>
      </div>

      <div className="lg:hidden mt-6 text-sm text-slate-500 leading-relaxed">
        <p>{explanation} What you open, save and hide stays on this device.</p>
        <p className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
          {!userProfile?.university && memory.university && <button type="button" onClick={() => pickUniversity('')} className="link-more">Change university</button>}
          {hasHabits && <button type="button" onClick={startOver} className="link-more">Start over</button>}
        </p>
      </div>

      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card max-w-xl w-full p-6 sm:p-8 max-h-[90vh] overflow-y-auto shadow-2xl border-soft bg-white">
            <div className="flex items-start justify-between pb-3 border-b border-soft">
              <div>
                <h3 className="text-xl font-black navy">Share your news</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  A new job, an award, a reunion. An administrator reads it first.
                </p>
              </div>
              <button
                onClick={() => setShowSubmitModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 font-bold text-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitNews} className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Headline *</label>
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="account-input"
                  placeholder="e.g. DU CSE 2007 batch plans a reunion"
                  required
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Category *</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as NewsCategory)}
                    className="account-input bg-white cursor-pointer"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Award, if any
                  </label>
                  <input
                    value={newPrizeName}
                    onChange={(e) => setNewPrizeName(e.target.value)}
                    className="account-input"
                    placeholder="e.g. IEEE Fellow 2026, Gold Medal"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">University</label>
                  <input
                    value={newUniversity}
                    onChange={(e) => setNewUniversity(e.target.value)}
                    className="account-input"
                    placeholder="e.g. University of Dhaka"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Department</label>
                  <input
                    value={newDepartment}
                    onChange={(e) => setNewDepartment(e.target.value)}
                    className="account-input"
                    placeholder="e.g. Computer Science & Engineering"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Link</label>
                <input
                  value={newSourceUrl}
                  onChange={(e) => setNewSourceUrl(e.target.value)}
                  className="account-input"
                  placeholder="https://..."
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Summary *</label>
                <input
                  value={newSummary}
                  onChange={(e) => setNewSummary(e.target.value)}
                  className="account-input"
                  placeholder="One or two sentences"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Full story *</label>
                <textarea
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  rows={4}
                  className="account-input"
                  placeholder="What happened, when, and who was involved"
                  required
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-soft">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn btn-primary"
                >
                  {submitting ? 'Sending…' : 'Send for review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Article Confirmation Modal */}
      {articleToDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card max-w-md w-full p-6 shadow-2xl border-soft bg-white">
            <h3 className="text-lg font-black navy">Delete this story?</h3>
            <p className="text-xs text-slate-600 mt-2">
              “{articleToDelete.title}” will be removed for everyone. This is recorded in the activity log.
            </p>

            <div className="mt-4">
              <label className="text-xs font-bold text-slate-700 block mb-1">
                Deletion Reason
              </label>
              <input
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="e.g. Outdated announcement, false report..."
                className="w-full border border-soft rounded-xl px-3 py-2 text-xs outline-none bg-white"
              />
            </div>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setArticleToDelete(null)}
                className="btn btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs px-4 py-2 rounded-xl transition cursor-pointer"
              >
                Delete Article
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
