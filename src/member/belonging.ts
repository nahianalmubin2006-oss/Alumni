import { unitOf } from '../data/faculties';
import { getUniversityInfo } from '../data/universityInfo';
import { hasJoined } from '../utils/hasJoined';
import { uniquePeople } from '../utils/uniquePeople';
import type { AlumniRecord, UserProfile } from '../types';

export const plainKey = (value?: string) => (value || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
const yearOf = (person: AlumniRecord) => String(person.graduationYear || person.batch || '');
const shortOf = (name?: string) => getUniversityInfo(name)?.short || name || '';

/** People with an account. Profiles gathered from public sources are not counted as having come. */
export const members = (alumni: AlumniRecord[]) => uniquePeople(alumni).filter((a) => a.status === 'APPROVED' && hasJoined(a));

export const batchmates = (alumni: AlumniRecord[], university?: string, department?: string, year?: string) =>
  members(alumni).filter((a) => plainKey(a.university) === plainKey(university) && plainKey(a.department) === plainKey(department) && (!year || yearOf(a) === year));

/** The next round number worth reaching. Small steps first, so the next one is always within sight. */
export const nextGoal = (count: number) => [3, 5, 10, 25, 50, 100, 250].find((goal) => goal > count) || count + 100;

/** "The first from your batch", or the place someone took among those who came. Empty when unknown. */
export function placeTaken(alumni: AlumniRecord[], profile: UserProfile): string {
  if (profile.profileType !== 'Alumni' || !profile.university || !profile.department) return '';
  const earlier = (people: AlumniRecord[]) => people.filter((a) => a.userId !== profile.uid && (a.createdAt || '') < (profile.createdAt || '')).length;
  const batch = batchmates(alumni, profile.university, profile.department, profile.graduationYear);
  if (profile.graduationYear && earlier(batch) === 0) return `First of the class of ${profile.graduationYear}`;
  const place = earlier(batchmates(alumni, profile.university, profile.department)) + 1;
  return place === 1 ? `First from the ${unitOf(profile.university)}` : `Number ${place} from the ${unitOf(profile.university)}`;
}

/** Where a university stands among those whose graduates have come, and how far the next one is. */
export function standing(alumni: AlumniRecord[], university?: string): { count: number; place: number; next?: { name: string; gap: number } } {
  const counts = new Map<string, { name: string; count: number }>();
  members(alumni).forEach((a) => {
    const entry = counts.get(plainKey(a.university)) || { name: a.university, count: 0 };
    counts.set(plainKey(a.university), { ...entry, count: entry.count + 1 });
  });
  const mine = counts.get(plainKey(university))?.count || 0;
  const ahead = [...counts.values()].filter((entry) => entry.count > mine).sort((a, b) => a.count - b.count);
  return {
    count: mine,
    place: ahead.length + 1,
    next: ahead[0] && { name: shortOf(ahead[0].name), gap: ahead[0].count - mine },
  };
}

/** A short address that fills in the joining form with the inviter's own batch. */
export function inviteLink(profile: UserProfile, origin: string): string {
  const params = new URLSearchParams({ by: profile.uid || profile.id });
  // Students are not in the public list, so their class travels in the address.
  if (profile.profileType !== 'Alumni' || profile.publicDirectoryVisible === false) {
    params.set('type', profile.profileType === 'Alumni' ? 'Alumni' : 'Student');
    if (profile.university) params.set('uni', profile.university);
    if (profile.department) params.set('dept', profile.department);
    if (profile.graduationYear) params.set('year', profile.graduationYear);
  }
  return `${origin}/join?${params}`;
}

export function inviteText(profile: UserProfile, here: number, link: string, language: 'bn' | 'en'): string {
  const campus = shortOf(profile.university);
  const group = [campus, profile.department, profile.profileType === 'Alumni' && profile.graduationYear].filter(Boolean).join(' ');
  if (language === 'en') {
    const count = here > 1 ? `There are ${here} of us so far.` : 'I am the first one there.';
    return `I am getting everyone from ${group} back in one place. ${count} Your seat is still empty. It takes about two minutes:\n${link}`;
  }
  const bangla = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
  const count = here > 1 ? `এখন পর্যন্ত আমরা ${bangla(here)} জন।` : 'এখন পর্যন্ত শুধু আমি আছি।';
  return `${group}-এর সবাইকে আবার এক জায়গায় আনছি। ${count} তোমার জায়গাটা খালি আছে, মিনিট দুয়েক লাগবে:\n${link}`;
}
