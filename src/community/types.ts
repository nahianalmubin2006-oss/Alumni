/** The four things members put up for each other. Each has its own collection, named like its page. */
export type Kind = 'events' | 'jobs' | 'questions' | 'memories';

export interface Entry {
  id: string;
  kind: Kind;
  authorId: string;
  authorName: string;
  authorUniversity: string;
  authorDepartment: string;
  authorYear: string;
  /** Events and jobs wait for an administrator; questions and memories appear at once. */
  status: 'PENDING' | 'PUBLISHED' | 'HIDDEN';
  title: string;
  text: string;
  createdAt: string;
  /** Who is coming, who wants to know too, or whose heart it touched. */
  people: string[];
  answeredBy: string[];
  /** The organiser called it off, or the job has been filled. */
  closed: boolean;
  /** Day and time on the clock of the place itself: "2027-02-14T18:00". */
  startsAt?: string;
  isOnline?: boolean;
  place?: string;
  link?: string;
  company?: string;
  jobType?: string;
  canRefer?: boolean;
  /** Last day to apply: "2027-02-14". */
  closesOn?: string;
  topic?: string;
  year?: string;
  imageUrl?: string;
}

export interface Answer {
  id: string;
  authorId: string;
  authorName: string;
  authorUniversity: string;
  authorYear: string;
  text: string;
  createdAt: string;
}

export const JOB_TYPES = ['Full time', 'Part time', 'Internship', 'Contract', 'Research'];
export const TOPICS = ['Study abroad', 'Jobs', 'BCS', 'Research', 'Business', 'Campus life', 'Something else'];
export const WAITS = (kind: Kind) => kind === 'events' || kind === 'jobs';

const LAST = 9999999999999;
/** Names count down over time. A list in order of name is then newest first, without an index to set up. */
export const newId = (now = Date.now(), random = Math.random) =>
  `${String(LAST - now).padStart(13, '0')}-${Array.from({ length: 8 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(random() * 32)]).join('')}`;

const two = (n: number) => String(n).padStart(2, '0');
/** What the clock here says, in the same form as the times of events. */
export const clock = (date = new Date()) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;

/** An event stays on top until the end of its day, so latecomers still find the address. */
export const isOver = (entry: Entry, now = clock()) =>
  entry.kind === 'events' ? (entry.startsAt || '').slice(0, 10) < now.slice(0, 10)
    : entry.kind === 'jobs' ? entry.closed || Boolean(entry.closesOn && entry.closesOn < now.slice(0, 10)) : false;

export const daysUntil = (day: string, now = clock()) => Math.round((Date.parse(`${day.slice(0, 10)}T00:00Z`) - Date.parse(`${now.slice(0, 10)}T00:00Z`)) / 86400000);

export function whenText(startsAt = ''): string {
  const time = new Date(`${startsAt}:00Z`);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(startsAt) || Number.isNaN(time.getTime())) return '';
  return time.toLocaleString('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true }).replace(' at ', ', ');
}

/** A ready page of Google Calendar. Nothing is sent anywhere until the person presses save there. */
export function calendarLink(entry: Entry, page: string): string {
  const start = new Date(`${entry.startsAt}:00Z`);
  const form = (date: Date) => date.toISOString().slice(0, 19).replace(/[-:]/g, '');
  const params = new URLSearchParams({ action: 'TEMPLATE', text: entry.title, dates: `${form(start)}/${form(new Date(start.getTime() + 2 * 3600000))}`, details: page, location: entry.place || '' });
  if (entry.isOnline) params.set('ctz', 'Asia/Dhaka');
  return `https://calendar.google.com/calendar/render?${params}`;
}

/** The first thing that is wrong, in words for the person who wrote it. Empty when all is well. */
export function problemWith(kind: Kind, draft: Partial<Entry>, now = clock()): string {
  const title = draft.title?.trim() || '';
  const text = draft.text?.trim() || '';
  if (title.length < 3) return { events: 'Give the event a name.', jobs: 'Write what the job is.', questions: 'Write your question.', memories: 'Write one line about this memory.' }[kind];
  if (title.length > 200) return 'Please make the first line shorter.';
  if (text.length > 4000) return 'This is too long. Please leave something out.';
  if (kind === 'events') {
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(draft.startsAt || '')) return 'Choose the day and the time.';
    if (draft.startsAt! < now) return 'That time has already passed.';
    if (!draft.isOnline && !draft.place?.trim()) return 'Write where it is.';
  }
  if (kind === 'jobs') {
    if (!draft.company?.trim()) return 'Write where the job is.';
    if (draft.closesOn && draft.closesOn < now.slice(0, 10)) return 'The last day to apply has already passed.';
  }
  if (kind === 'memories' && draft.year && !/^(19|20)\d\d$/.test(draft.year)) return 'Write the year with four digits, such as 2009.';
  return '';
}
