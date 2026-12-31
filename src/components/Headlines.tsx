import React, { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { ALL_DIRECTORY_UNIVERSITIES } from '../data/initialData';
import { getUniversityInfo } from '../data/universityInfo';
import { HAS_SERVER } from '../hosting';
import { UniversityLogo } from './UniversityLogo';

export interface Headline {
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  university?: string;
}

/** The published site collects headlines once a day into one file; this picks the ones for a page. */
function publishedHeadlines(items: Headline[], university: string): Headline[] {
  return university ? items.filter((item) => universityOf(item) === university) : items;
}

/** Recent headlines collected by the server. `live` is false when only saved stories are available. */
export function useHeadlines(university = '') {
  const [state, setState] = useState<{ items: Headline[]; live: boolean; loading: boolean }>({ items: [], live: false, loading: true });
  useEffect(() => {
    let cancelled = false;
    setState({ items: [], live: false, loading: true });
    const request = HAS_SERVER
      ? fetch(`/api/news/live${university ? `?university=${encodeURIComponent(university)}` : ''}`)
      : fetch('/live-news.json');
    request
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data) => (HAS_SERVER ? data : { ...data, items: publishedHeadlines(data.items || [], university) }))
      .then((data) => !cancelled && setState({ items: data.items || [], live: Boolean(data.live), loading: false }))
      .catch(() => !cancelled && setState({ items: [], live: false, loading: false }));
    return () => {
      cancelled = true;
    };
  }, [university]);
  return state;
}

/** Finds which university a headline is about, so its logo can be shown. */
function universityOf(item: Headline): string | undefined {
  if (item.university) return item.university;
  const title = item.title.toLowerCase();
  return ALL_DIRECTORY_UNIVERSITIES.find((u) => {
    if (title.includes(u.name.toLowerCase())) return true;
    const short = getUniversityInfo(u.name)?.short;
    return Boolean(short && short.length >= 3 && new RegExp(`\\b${short.replace(/[^a-z0-9]/gi, '')}\\b`, 'i').test(item.title));
  })?.name;
}

export function formatNewsDate(value: string): string {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const HeadlineRow: React.FC<{ item: Headline; large?: boolean }> = ({ item, large }) => {
  const university = universityOf(item);
  return (
    <a href={item.url} target="_blank" rel="noopener noreferrer" className={`group flex gap-4 ${large ? 'flex-col justify-between h-full' : 'items-start py-4'}`}>
      {university ? (
        <UniversityLogo name={university} size={large ? 'lg' : 'sm'} />
      ) : (
        <span className={`shrink-0 rounded-lg bg-slate-100 text-slate-500 font-bold flex items-center justify-center ${large ? 'w-18 h-18 text-2xl' : 'w-9 h-9 text-sm'}`} aria-hidden="true">
          {(item.source || 'N').charAt(0)}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={`block font-bold text-slate-900 group-hover:text-blue-700 transition ${large ? 'text-2xl sm:text-3xl leading-tight display' : 'text-base leading-snug'}`}>
          {item.title}
        </span>
        <span className="flex items-center gap-1.5 mt-2 text-sm text-slate-500">
          {[item.source, formatNewsDate(item.publishedAt)].filter(Boolean).join(', ')}
          <ArrowUpRight className="w-4 h-4 shrink-0" />
        </span>
      </span>
    </a>
  );
};
