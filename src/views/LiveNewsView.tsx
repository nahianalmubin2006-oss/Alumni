import React, { useMemo, useState } from 'react';
import { PenLine, Search } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { NewsArticle, NewsCategory } from '../types';
import { HeadlineRow, formatNewsDate, useHeadlines } from '../components/Headlines';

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

const DEFAULT_IMAGE_HOST = 'images.unsplash.com';

export const LiveNewsView: React.FC<LiveNewsViewProps> = ({ onNavigate }) => {
  const { news, createNewsArticle, deleteNewsArticle, canUserManageArticle, universities } = useData();
  const { currentUser, userProfile } = useAuth();

  const [university, setUniversity] = useState('');
  const [search, setSearch] = useState('');
  const { items, live, loading } = useHeadlines(university);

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
  const matches = (...values: Array<string | undefined>) => values.join(' ').toLowerCase().includes(search.trim().toLowerCase());

  const headlines = items.filter((item) => matches(item.title, item.source));
  // Machine-written stories cannot be checked, so only stories written by people are listed.
  const memberStories = news
    .filter((n) => n.status === 'PUBLISHED' && !n.isAiGenerated && !['ai-news-bot', 'admin-system'].includes(n.authorId))
    .filter((n) => (!university || n.university?.toLowerCase() === university.toLowerCase()) && matches(n.title, n.summary, n.university))
    .sort((a, b) => (b.publishedAt || b.createdAt).localeCompare(a.publishedAt || a.createdAt));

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
            {live ? 'Headlines from Bangladeshi news sites, refreshed every 30 minutes.' : 'Recent stories about Bangladeshi universities and their graduates.'}
          </p>
        </div>
        <button type="button" onClick={() => (currentUser ? setShowSubmitModal(true) : onNavigate('account', { mode: 'login' }))} className="btn btn-primary">
          <PenLine className="w-4 h-4" /> Share your news
        </button>
      </div>

      {feedback && <p role="status" className="mt-6 rounded-2xl bg-blue-50 text-blue-800 font-semibold px-5 py-4">{feedback}</p>}

      <div className="mt-8 grid sm:grid-cols-2 gap-3">
        <label className="relative block">
          <span className="sr-only">Search headlines</span>
          <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search headlines" className="account-input account-input-icon" />
        </label>
        <select aria-label="University" value={university} onChange={(e) => setUniversity(e.target.value)} className="account-input cursor-pointer">
          <option value="">All universities</option>
          {universityNames.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="mt-8 space-y-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-16 rounded-2xl bg-slate-100 animate-pulse" />)}</div>
      ) : headlines.length > 0 ? (
        <div className="mt-8 grid lg:grid-cols-5 gap-x-12 gap-y-6">
          <div className="lg:col-span-2">
            <div className="rounded-3xl bg-blue-50 p-6 sm:p-8 min-h-72 lg:sticky lg:top-24">
              <HeadlineRow item={headlines[0]} large />
            </div>
          </div>
          <div className="lg:col-span-3 divide-y divide-slate-200">
            {headlines.slice(1).map((item) => <HeadlineRow key={item.url} item={item} />)}
          </div>
        </div>
      ) : (
        <p className="mt-10 text-base text-slate-600">
          No recent headlines{university ? ` about ${university}` : ''}{search ? ` matching “${search}”` : ''}.
          {(university || search) && (
            <button type="button" onClick={() => { setUniversity(''); setSearch(''); }} className="ml-2 link-more">Show all news</button>
          )}
        </p>
      )}

      {memberStories.length > 0 && (
        <section className="mt-16">
          <h2 className="section-title">From our members</h2>
          <div className="mt-6 grid sm:grid-cols-2 gap-5">
            {memberStories.map((story) => (
              <article key={story.id} className="card p-6 flex flex-col">
                {story.imageUrl && !story.imageUrl.includes(DEFAULT_IMAGE_HOST) && (
                  <img src={story.imageUrl} alt="" loading="lazy" className="w-full h-44 object-cover rounded-xl mb-5" />
                )}
                <h3 className="display text-xl font-bold navy leading-snug">
                  <button type="button" onClick={() => onNavigate('newsDetail', { id: story.id })} className="text-left hover:text-blue-700 cursor-pointer">{story.title}</button>
                </h3>
                <p className="mt-2 text-base text-slate-600 line-clamp-3 flex-1">{story.summary}</p>
                <div className="mt-4 flex items-center justify-between gap-3 text-sm text-slate-500">
                  <span>{[story.authorName, formatNewsDate(story.publishedAt || story.createdAt)].filter(Boolean).join(', ')}</span>
                  {canUserManageArticle(story) && (
                    <button type="button" onClick={() => setArticleToDelete(story)} className="font-semibold text-rose-600 hover:underline cursor-pointer">Delete</button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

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
