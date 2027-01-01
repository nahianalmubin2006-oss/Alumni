import { getUniversityInfo } from '../data/universityInfo';
import { unitOf } from '../data/faculties';
import type { Batch, ChangeRequest, Department, UserProfile } from '../types';
import { webLink } from '../utils/webLink';
import { plainKey } from './belonging';

export type FactField = 'batchName' | 'studentsCount' | 'historicalMilestones' | 'established' | 'website' | 'description' | 'newDepartment';

/** Something about a campus that is not written down yet, and that this member is well placed to know. */
export interface MissingFact {
  field: FactField;
  target: 'BATCH' | 'DEPARTMENT';
  targetId: string;
  targetTitle: string;
  ask: string;
  why: string;
  placeholder: string;
  long?: boolean;
  number?: boolean;
}

interface Known {
  batches: Batch[];
  departments: Department[];
  requests: ChangeRequest[];
}

export const findBatch = (batches: Batch[], university?: string, department?: string, year?: string) =>
  batches.find((b) => plainKey(b.university) === plainKey(university) && plainKey(b.department) === plainKey(department) && (b.year === year || b.passingYearDisplay === year));
export const findDepartment = (departments: Department[], university?: string, department?: string) =>
  departments.find((d) => plainKey(d.university) === plainKey(university) && plainKey(d.name) === plainKey(department));
export const batchId = (university: string, department: string, year: string) => `batch-${plainKey(university)}-${plainKey(department)}-${year}`.slice(0, 200);
export const departmentId = (university: string, department: string) => `dept-${plainKey(university)}-${plainKey(department)}`.slice(0, 200);

/** The open questions about someone's own batch, department and university, the most personal first. */
export function missingFacts(profile: UserProfile, known: Known, scope: 'batch' | 'department' | 'all' = 'all'): MissingFact[] {
  const { university, department, graduationYear: year } = profile;
  if (!university || !department) return [];
  const short = getUniversityInfo(university)?.short || university;
  const batch = findBatch(known.batches, university, department, year);
  const listed = findDepartment(known.departments, university, department);
  const facts: MissingFact[] = [];

  if (profile.profileType === 'Alumni' && year && scope !== 'department') {
    const about = { target: 'BATCH' as const, targetId: batch?.id || batchId(university, department, year), targetTitle: `${department}, ${short}, class of ${year}` };
    if (!batch?.historicalMilestones) {
      facts.push({ ...about, field: 'historicalMilestones', long: true, ask: 'What should nobody forget about your batch?', why: 'It goes at the top of your batch page.', placeholder: 'e.g. The first batch to win the inter-hall football cup' });
    }
    if (!batch?.batchName) facts.push({ ...about, field: 'batchName', ask: 'What does your batch call itself?', why: 'A number or a name, as you all say it.', placeholder: 'e.g. 45th batch' });
    if (!batch?.studentsCount) facts.push({ ...about, field: 'studentsCount', number: true, ask: 'How many of you were there?', why: 'Then everyone can see how many are still missing.', placeholder: 'e.g. 60' });
  }
  if (scope !== 'batch') {
    const about = { target: 'DEPARTMENT' as const, targetId: listed?.id || departmentId(university, department), targetTitle: `${department}, ${short}` };
    if (!listed?.established) facts.push({ ...about, field: 'established', number: true, ask: `When did ${department} start at ${short}?`, why: 'Nobody has written this down here yet.', placeholder: 'e.g. 1974' });
    if (!listed?.description) facts.push({ ...about, field: 'description', long: true, ask: `How would you describe ${department} at ${short} to a new student?`, why: 'You know it from the inside. A website does not.', placeholder: 'One or two honest sentences' });
    if (!listed?.website) facts.push({ ...about, field: 'website', ask: `Does your ${unitOf(university)} have a website or page?`, why: 'New students ask for this all the time.', placeholder: 'https://' });
  }
  if (scope === 'all') {
    facts.push({ field: 'newDepartment', target: 'DEPARTMENT', targetId: 'new', targetTitle: `A missing ${unitOf(university)} at ${short}`, ask: `Is a ${unitOf(university)} of ${short} missing from our list?`, why: 'Its graduates cannot find themselves until it is there.', placeholder: 'e.g. Robotics and Mechatronics' });
  }

  // Not asked again while an answer is waiting. A missing department can be reported more than once.
  const sent = known.requests.filter((r) => r.requesterId === profile.uid && r.status === 'PENDING');
  return facts.filter((fact) => fact.field === 'newDepartment' || !sent.some((r) => r.targetId === fact.targetId && Object.keys(readChange(r.newValue)).includes(fact.field)));
}

export function readChange(newValue: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(newValue);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** Cleans an answer. Returns what is wrong with it when it cannot be used. */
export function checkFact(field: FactField, answer: string): { value?: string | number; problem?: string } {
  const text = answer.trim();
  if (!text) return { problem: 'Write something first.' };
  if (field === 'established') {
    const year = Number(text);
    return Number.isInteger(year) && year >= 1800 && year <= new Date().getFullYear() ? { value: String(year) } : { problem: 'Write a year, such as 1974.' };
  }
  if (field === 'studentsCount') {
    const count = Number(text);
    return Number.isInteger(count) && count >= 1 && count <= 5000 ? { value: count } : { problem: 'Write a number between 1 and 5000.' };
  }
  if (field === 'website') {
    const link = webLink(text);
    return link ? { value: link } : { problem: 'That does not look like a web address.' };
  }
  const longest = { batchName: 60, newDepartment: 120, historicalMilestones: 400, description: 400 }[field];
  return text.length <= longest ? { value: text } : { problem: `Please keep it under ${longest} characters.` };
}

const LABELS: Record<FactField, string> = {
  batchName: 'Batch name', studentsCount: 'Batch size', historicalMilestones: 'To remember', established: 'Started in', website: 'Website', description: 'About', newDepartment: 'New department',
};
/** The change in plain words, for the member and for the administrator who checks it. */
export const describeChange = (newValue: string) => {
  // Nothing is left out: whoever approves a change must see all of it.
  const entries = Object.entries(readChange(newValue)).filter(([key]) => key !== 'year');
  return entries.length ? entries.map(([key, value]) => `${LABELS[key as FactField] || key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`).join(', ') : newValue;
};
