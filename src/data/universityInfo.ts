import info from './universityInfo.json';

export interface UniversityInfo {
  short: string;
  established: string;
  location: string;
  division: string;
  wikipedia: string;
  website?: string;
  summary?: string;
  logo?: string;
}

const UNIVERSITY_INFO = info as Record<string, UniversityInfo>;
const byLowerName = new Map(Object.entries(UNIVERSITY_INFO).map(([name, value]) => [name.toLowerCase(), value]));

/** Founding year, place, short name and logo for the universities in the directory. */
export function getUniversityInfo(name?: string): UniversityInfo | undefined {
  return byLowerName.get((name || '').trim().toLowerCase());
}

/** Matches full names, short names (BUET) and "Dhaka University" style word order. */
export function matchesUniversitySearch(name: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const item = getUniversityInfo(name);
  if (item?.short.toLowerCase() === q) return true;
  const haystack = `${name} ${item?.short || ''} ${item?.location || ''}`.toLowerCase();
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

export const UNIVERSITY_LOGO_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(UNIVERSITY_INFO).flatMap(([name, value]) => (value.logo ? [[name, value.logo]] : []))
);
