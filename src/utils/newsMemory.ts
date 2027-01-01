import { useEffect, useRef, useState } from 'react';
import type { FeedItem, Reader, Topic } from './newsRanking';
import type { UserProfile } from '../types';

/** Reading habits. They stay in this browser: nobody else, the site's owner included, can see them. */
export interface NewsMemory {
  university?: string;
  topics: Partial<Record<Topic, number>>;
  lessOf: Partial<Record<Topic, number>>;
  opened: string[];
  hidden: string[];
  saved: FeedItem[];
  lastVisit?: string;
}

const EMPTY: NewsMemory = { topics: {}, lessOf: {}, opened: [], hidden: [], saved: [] };
const keyFor = (uid?: string) => `news-feed:${uid || 'visitor'}`;

export function readNewsMemory(uid?: string): NewsMemory {
  try {
    const stored = JSON.parse(localStorage.getItem(keyFor(uid)) || '{}');
    return { ...EMPTY, ...(stored && typeof stored === 'object' ? stored : {}) };
  } catch {
    return EMPTY;
  }
}

function write(uid: string | undefined, memory: NewsMemory) {
  try {
    localStorage.setItem(keyFor(uid), JSON.stringify({
      ...memory, opened: memory.opened.slice(-200), hidden: memory.hidden.slice(-200), saved: memory.saved.slice(0, 60),
    }));
  } catch {
    // Private windows can refuse storage. The feed then simply forgets.
  }
}

export function useNewsMemory(uid?: string) {
  const [memory, setMemory] = useState(() => readNewsMemory(uid));
  const owner = useRef(uid);
  useEffect(() => {
    if (owner.current === uid) return;
    owner.current = uid;
    setMemory(readNewsMemory(uid));
  }, [uid]);

  const change = (update: (memory: NewsMemory) => NewsMemory) => {
    setMemory((current) => {
      const next = update(current);
      write(uid, next);
      return next;
    });
  };
  return { memory, change, forget: () => change((m) => ({ ...EMPTY, saved: m.saved, lastVisit: m.lastVisit })) };
}

/** Joins the profile with the habits. A visitor without a profile may have picked a university. */
export function readerFrom(profile: UserProfile | null, memory: NewsMemory): Reader {
  return {
    university: profile?.university || memory.university,
    department: profile?.department,
    followed: profile?.followedUniversities,
    isStudent: profile?.profileType === 'Student',
    topics: memory.topics,
    lessOf: memory.lessOf,
    opened: memory.opened,
  };
}
