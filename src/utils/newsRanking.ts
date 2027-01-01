import { ALL_DIRECTORY_UNIVERSITIES } from '../data/initialData';
import { getUniversityInfo } from '../data/universityInfo';
import type { NewsCategory } from '../types';

/** One entry of the feed: a headline from a news site, or a story written by a member. */
export interface FeedItem {
  id: string;
  title: string;
  publishedAt: string;
  source: string;
  url?: string;
  summary?: string;
  imageUrl?: string;
  university?: string;
  department?: string;
  category?: NewsCategory;
  storyId?: string;
}

export const TOPICS = ['Achievements', 'Alumni', 'Scholarships', 'Jobs', 'Research', 'Events', 'Admissions', 'Campus'] as const;
export type Topic = (typeof TOPICS)[number];

/** What is known about the person reading. Everything is optional: a visitor may have told us nothing. */
export interface Reader {
  university?: string;
  department?: string;
  followed?: string[];
  isStudent?: boolean;
  /** How often they opened each topic, counted on their own device. */
  topics?: Partial<Record<Topic, number>>;
  /** Topics they asked to see less of. */
  lessOf?: Partial<Record<Topic, number>>;
  opened?: string[];
}

export interface RankedItem {
  item: FeedItem;
  topic: Topic;
  /** Shown on the card, so it is always clear why something is near the top. */
  reason?: string;
}

const DAY = 24 * 60 * 60 * 1000;
const same = (a?: string, b?: string) => Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());

const CATEGORY_TOPIC: Record<NewsCategory, Topic> = {
  'Alumni special achievements': 'Achievements',
  'Alumni achievements': 'Achievements',
  'University announcements': 'Campus',
  'Department announcements': 'Campus',
  Research: 'Research',
  Scholarships: 'Scholarships',
  Jobs: 'Jobs',
  Events: 'Events',
  'General education news': 'Campus',
};

// A sad or violent story can mention an award or a job. It must never be dressed up as good news.
const SERIOUS = /\b(dies|died|dead|death|killed|kills|murder\w*|suicide|rape\w*|harass\w*|assault\w*|attack\w*|clash\w*|injur\w*|arrest\w*|protest\w*|blockade|expel\w*|suspen\w*|accident|crash|bomb\w*|shot|corruption|condol\w*|mourn\w*|obituary)\b/i;

const TOPIC_WORDS: Array<[Topic, RegExp]> = [
  ['Scholarships', /\b(scholarships?|fellowships?|stipends?|study abroad|fulbright|chevening|erasmus|grants?)\b/i],
  ['Achievements', /\b(wins?|won|awards?|awarded|medals?|champions?|prizes?|honou?red|ranks?|ranked|rankings?|achiev\w*|first bangladeshi|record|recogni[sz]ed)\b/i],
  ['Jobs', /\b(jobs?|careers?|hiring|recruit\w*|internships?|employ\w*|vacanc\w*)\b/i],
  ['Alumni', /\b(alumni|alumnus|alumna|reunions?|graduates?)\b/i],
  ['Research', /\b(research\w*|study finds|scientists?|innovat\w*|invent\w*|discover\w*|journal|laborator\w*)\b/i],
  ['Admissions', /\b(admissions?|entrance|enrol\w*|admission test)\b/i],
  ['Events', /\b(conferences?|seminars?|workshops?|festivals?|fairs?|summit|convocations?|symposium|celebrat\w*|competition|contest)\b/i],
];

export function topicOf(item: FeedItem): Topic {
  if (item.category) return CATEGORY_TOPIC[item.category] || 'Campus';
  if (SERIOUS.test(item.title)) return 'Campus';
  return TOPIC_WORDS.find(([, words]) => words.test(item.title))?.[0] || 'Campus';
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const UNIVERSITY_PATTERNS = ALL_DIRECTORY_UNIVERSITIES.map(({ name }) => {
  const short = getUniversityInfo(name)?.short || '';
  const place = name.match(/^University of (\w+)$/)?.[1];
  return {
    name,
    // "Dhaka University" is the University of Dhaka, but "Dhaka University of Engineering" is not.
    words: new RegExp(`${escape(name)}${place ? `|\\b${place} University\\b(?! of)` : ''}`, 'i'),
    // Capitals only: JUST is a university and "just" is a word.
    short: short.length >= 3 ? new RegExp(`\\b${escape(short)}\\b`) : null,
  };
}).sort((a, b) => b.name.length - a.name.length);
const universityByTitle = new Map<string, string | undefined>();

/** Finds which university a headline is about. */
export function universityOf(item: { title: string; university?: string }): string | undefined {
  if (item.university) return item.university;
  if (!universityByTitle.has(item.title)) {
    const found = UNIVERSITY_PATTERNS.find((u) => u.words.test(item.title)) || UNIVERSITY_PATTERNS.find((u) => u.short?.test(item.title));
    universityByTitle.set(item.title, found?.name);
  }
  return universityByTitle.get(item.title);
}

// Words that appear in department names and in any other campus headline, so they prove nothing alone.
const COMMON_WORDS = /^(and|the|of|for|in|department|school|institute|faculty|science|sciences|engineering|technology|studies|management|administration|public|international|general|social|applied|information|development|education|research|community|resource|systems?|national|human|communication)$/i;

/** True when a headline names a department, by its special words or its capital letters (CSE, EEE). */
export function mentionsDepartment(title: string, department?: string): boolean {
  if (!department) return false;
  const words = department.replace(/\(.*?\)/g, ' ').split(/[^A-Za-z]+/).filter(Boolean);
  const special = words.filter((word) => word.length > 2 && !COMMON_WORDS.test(word));
  if (special.some((word) => new RegExp(`\\b${word}\\b`, 'i').test(title))) return true;
  const letters = words.filter((word) => !/^(and|of|the|for|in)$/i.test(word)).map((word) => word[0].toUpperCase()).join('');
  if (letters.length >= 3 && new RegExp(`\\b${letters}\\b`).test(title)) return true;
  return special.length === 0 && words.length > 1 && title.toLowerCase().includes(department.toLowerCase());
}

// Achievements and useful news are shared most (Berger and Milkman, 2012). Bad news draws clicks
// (Robertson et al., 2023), but is given no lift here: people should leave feeling good about their campus.
const TOPIC_VALUE: Record<Topic, number> = {
  Achievements: 1, Alumni: 0.9, Scholarships: 0.9, Jobs: 0.9, Research: 0.6, Events: 0.4, Admissions: 0.1, Campus: 0,
};

/** Scores one story for one reader. `personal` tells whether it belongs to their own campus or choices. */
function score(item: FeedItem, reader: Reader, now: number) {
  const topic = topicOf(item);
  const university = universityOf(item);
  const time = new Date(item.publishedAt).getTime();
  const age = Number.isNaN(time) ? 30 : Math.max(0, (now - time) / DAY);

  const isMine = same(university, reader.university);
  const isMyDepartment = (same(item.department, reader.department) || mentionsDepartment(item.title, reader.department))
    && (isMine || !university);
  const isMyField = !isMyDepartment && mentionsDepartment(item.title, reader.department);
  const isFollowed = !isMine && Boolean(reader.followed?.some((name) => same(name, university)));
  const opens = reader.topics?.[topic] || 0;

  const value =
    3 * Math.exp(-age / 7)
    + TOPIC_VALUE[topic]
    + (reader.isStudent && ['Scholarships', 'Jobs', 'Admissions'].includes(topic) ? 0.6 : 0)
    + (isMine ? 4 : 0)
    + (isMyDepartment ? 3 : isMyField ? 1.5 : 0)
    + (isFollowed ? 2.5 : 0)
    + Math.min(opens, 6) * 0.25
    - Math.min(reader.lessOf?.[topic] || 0, 3) * 1.5
    - (reader.opened?.includes(item.id) ? 2.5 : 0);

  const name = getUniversityInfo(university)?.short || university;
  const reason = isMyDepartment ? 'Your department'
    : isMine ? 'Your university'
      : isFollowed ? `You follow ${name}`
        : isMyField ? 'Your field'
          : opens >= 3 ? `You often read ${topic.toLowerCase()}` : undefined;
  return { item, topic, reason, university, value, personal: isMine || isMyDepartment || isFollowed || isMyField };
}

/**
 * Orders the feed for one reader. Their own campus comes first, but every fourth place goes to
 * something from outside it, and one university or topic never fills the screen by itself.
 */
export function rankFeed(items: FeedItem[], reader: Reader, now = Date.now()): RankedItem[] {
  const left = items.map((item) => score(item, reader, now)).sort((a, b) => b.value - a.value);
  const placed: typeof left = [];
  while (left.length > 0) {
    const recent = placed.slice(-3);
    const wantsOutside = recent.length === 3 && recent.every((entry) => entry.personal) && left.some((entry) => !entry.personal);
    let best = -1;
    let bestValue = -Infinity;
    left.forEach((entry, index) => {
      if (wantsOutside && entry.personal) return;
      const repeats = recent.filter((other) => !entry.personal && same(other.university, entry.university)).length;
      const sameTopic = recent.filter((other) => other.topic === entry.topic).length;
      const value = entry.value - repeats * 1.2 - sameTopic * 0.35;
      if (value > bestValue) [best, bestValue] = [index, value];
    });
    placed.push(left.splice(best, 1)[0]);
  }
  return placed.map(({ item, topic, reason }) => ({ item, topic, reason }));
}
