import React, { useState } from 'react';
import { ArrowUpRight, Award, Bookmark, Briefcase, CalendarDays, Check, EyeOff, FlaskConical, GraduationCap, Landmark, School, Share2, Users, type LucideIcon } from 'lucide-react';
import { getUniversityInfo } from '../data/universityInfo';
import { universityOf, type RankedItem, type Topic } from '../utils/newsRanking';
import { UniversityLogo } from './UniversityLogo';

export const TOPIC_ICONS: Record<Topic, LucideIcon> = {
  Achievements: Award,
  Alumni: Users,
  Scholarships: GraduationCap,
  Jobs: Briefcase,
  Research: FlaskConical,
  Events: CalendarDays,
  Admissions: School,
  Campus: Landmark,
};

/** "3 hours ago" is easier to place than a date, until about a week has passed. */
export function timeAgo(value: string, now = Date.now()): string {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '';
  const hours = Math.floor((now - date.getTime()) / 3600000);
  if (hours < 1) return 'Just now';
  if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

interface NewsCardProps {
  entry: RankedItem;
  /** Shows the headline large on a colour, the way a feed breaks up rows of plain text. */
  feature?: boolean;
  isNew?: boolean;
  saved: boolean;
  onOpen: () => void;
  onSave: () => void;
  onHide: () => void;
  onDelete?: () => void;
}

export const NewsCard: React.FC<NewsCardProps> = ({ entry, feature, isNew, saved, onOpen, onSave, onHide, onDelete }) => {
  const { item, topic, reason } = entry;
  const [copied, setCopied] = useState(false);
  const university = universityOf(item);
  const Icon = TOPIC_ICONS[topic];
  const shareUrl = item.url || `${window.location.origin}/news/view?id=${encodeURIComponent(item.storyId || '')}`;

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(`${item.title}\n${shareUrl}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Closing the share sheet is not an error.
    }
  };

  const link = item.url
    ? { href: item.url, target: '_blank', rel: 'noopener noreferrer', onClick: onOpen }
    : { href: shareUrl, onClick: (e: React.MouseEvent) => { e.preventDefault(); onOpen(); } };

  return (
    <article className="card news-card">
      <div className="flex items-center gap-3 px-4 sm:px-5 pt-4">
        {university ? (
          <UniversityLogo name={university} size="sm" className="news-avatar" />
        ) : (
          <span className="news-avatar shrink-0 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center" aria-hidden="true"><Icon className="w-5 h-5" /></span>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-bold navy leading-tight truncate">{university || item.source || 'Campus news'}</p>
          <p className="text-sm text-slate-500 truncate">{[university && item.source, timeAgo(item.publishedAt)].filter(Boolean).join(' · ')}</p>
        </div>
        {isNew && <span className="shrink-0 rounded-full bg-marigold text-[#0f1a3a] text-xs font-bold px-2.5 py-1">New</span>}
      </div>

      <a {...link} className={`group block ${feature ? 'mt-4' : 'mt-3 px-4 sm:px-5'}`}>
        {feature ? (
          <span className={`news-feature news-feature-${topic.toLowerCase()}`}>
            <span className="news-feature-title display">{item.title}</span>
            <Icon className="news-feature-icon" aria-hidden="true" />
          </span>
        ) : (
          <span className="block text-lg sm:text-xl font-bold navy leading-snug group-hover:text-blue-700 transition">{item.title}</span>
        )}
        {item.imageUrl && <img src={item.imageUrl} alt="" loading="lazy" className={`w-full max-h-80 object-cover ${feature ? '' : 'mt-3 rounded-2xl'}`} />}
        {item.summary && <span className={`block mt-2 text-base text-slate-600 line-clamp-3 ${feature ? 'px-4 sm:px-5' : ''}`}>{item.summary}</span>}
      </a>

      <p className="px-4 sm:px-5 mt-3 text-sm text-slate-500 flex flex-wrap items-center gap-x-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600"><Icon className="w-4 h-4" /> {topic}</span>
        {reason && <span>· {reason}</span>}
      </p>

      <div className="news-actions">
        <a {...link} aria-label={`Read: ${item.title}`}>Read <ArrowUpRight className="w-4 h-4" /></a>
        <button type="button" onClick={onSave} aria-pressed={saved}>
          <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} /> {saved ? 'Saved' : 'Save'}
        </button>
        <button type="button" onClick={share}>
          {copied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />} <span aria-live="polite">{copied ? 'Copied' : 'Share'}</span>
        </button>
        {onDelete ? (
          <button type="button" onClick={onDelete} className="text-rose-600">Delete</button>
        ) : (
          <button type="button" onClick={onHide} aria-label={`Hide, and show less ${topic.toLowerCase()}`}><EyeOff className="w-4 h-4" /> Hide</button>
        )}
      </div>
    </article>
  );
};

/** A short, friendly name for a university: BUET rather than the full title. */
export const shortName = (name: string) => getUniversityInfo(name)?.short || name;
