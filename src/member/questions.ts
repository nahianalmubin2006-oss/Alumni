import { getUniversityInfo } from '../data/universityInfo';
import type { UserProfile } from '../types';

export type QuestionId = 'photo' | 'job' | 'company' | 'place' | 'memory' | 'skills' | 'linkedin' | 'year';

export interface Question {
  id: QuestionId;
  ask: string;
  /** What good it does, said before anything is typed. */
  why: string;
  placeholder?: string;
  /** Ready answers, for people who do not want to type. */
  ideas?: string[];
  /** Said after saving, so it is clear what the answer changed. */
  thanks: (answer: string) => string;
}

const IDEAS: Array<[RegExp, string[]]> = [
  [/computer|software|information|data/i, ['Programming', 'Web development', 'Data science', 'Job interviews', 'Study abroad']],
  [/electr|civil|mechanic|architect|textile|engineer/i, ['Design software', 'Site work', 'Government jobs', 'Study abroad', 'Project management']],
  [/business|account|finance|marketing|management|econom|bank/i, ['Bank jobs', 'Excel', 'Starting a business', 'Marketing', 'MBA abroad']],
  [/medic|pharma|nurs|health|dent/i, ['Hospital work', 'Research', 'Higher degrees', 'Licensing exams', 'Study abroad']],
  [/law/i, ['Bar exam', 'Judicial service', 'Legal writing', 'Research', 'Study abroad']],
];
export const skillIdeas = (department = '') =>
  IDEAS.find(([words]) => words.test(department))?.[1] || ['BCS preparation', 'Research', 'Writing', 'Teaching', 'Study abroad'];

const shortName = (profile: UserProfile) => getUniversityInfo(profile.university)?.short || 'campus';

const QUESTIONS: Record<QuestionId, (profile: UserProfile) => Question> = {
  year: (p) => ({
    id: 'year',
    ask: p.profileType === 'Alumni' ? 'Which year did you graduate?' : 'Which year are you in now?',
    why: p.profileType === 'Alumni' ? 'This is how your own batch finds you.' : 'So others in your year can find you.',
    placeholder: p.profileType === 'Alumni' ? 'e.g. 2016' : 'e.g. 3rd year',
    ideas: p.profileType === 'Alumni' ? undefined : ['1st year', '2nd year', '3rd year', '4th year', 'Masters'],
    thanks: () => 'Saved. Your batch can find you now.',
  }),
  photo: () => ({
    id: 'photo',
    ask: 'Would your friends recognise you?',
    why: 'Many people share a name. Nobody shares your face.',
    thanks: () => 'There you are. Much easier to spot now.',
  }),
  job: (p) => ({
    id: 'job',
    ask: 'What do you do these days?',
    why: `Juniors in ${p.department || 'your department'} look at this to see where the subject can lead.`,
    placeholder: 'e.g. Structural engineer',
    ideas: ['Studying further', 'Running my own business', 'Teaching', 'Government service', 'Looking for work'],
    thanks: (answer) => `Anyone searching for “${answer}” will find you now.`,
  }),
  company: () => ({
    id: 'company',
    ask: 'And where is that?',
    why: 'Someone from your campus may already be there, or hoping to be.',
    placeholder: 'e.g. Square, BRAC, a school in Khulna',
    thanks: (answer) => `People looking for someone at ${answer} can now ask you.`,
  }),
  place: () => ({
    id: 'place',
    ask: 'Where has life taken you?',
    why: 'Friends who move to your city will know you are there.',
    thanks: (answer) => `You are on the map: ${answer}.`,
  }),
  memory: (p) => ({
    id: 'memory',
    ask: `What do you remember most from ${shortName(p)}?`,
    why: 'One line is plenty. It is what old friends read first.',
    placeholder: 'e.g. Tea at the back gate after every exam',
    ideas: ['The tea stall at ', 'The teacher who ', 'The night before ', 'My hall room in '],
    thanks: () => 'That will make somebody smile.',
  }),
  skills: () => ({
    id: 'skills',
    ask: 'What could someone ask you about?',
    why: 'Pick up to five. Students use this to choose who to write to.',
    placeholder: 'Something else',
    thanks: () => 'Good. Now they know what to ask.',
  }),
  linkedin: () => ({
    id: 'linkedin',
    ask: 'Where else can people find you?',
    why: 'A LinkedIn page lets an employer from your campus check you out quickly.',
    placeholder: 'linkedin.com/in/your-name',
    thanks: () => 'Linked.',
  }),
};

const ANSWERED: Record<QuestionId, (profile: UserProfile) => boolean> = {
  year: (p) => Boolean(p.profileType === 'Alumni' ? p.graduationYear : p.studentYear),
  photo: (p) => Boolean(p.photoUrl),
  job: (p) => Boolean(p.jobRole?.trim()),
  company: (p) => Boolean(p.company?.trim()),
  place: (p) => Boolean(p.city?.trim()),
  memory: (p) => Boolean(p.bio?.trim()),
  skills: (p) => Boolean(p.skills?.length),
  linkedin: (p) => Boolean(p.linkedin?.trim()),
};

/** Easy and rewarding first: a face and a job, then the rest. Students are not asked about work. */
const ORDER_ALUMNI: QuestionId[] = ['year', 'job', 'photo', 'memory', 'company', 'place', 'skills', 'linkedin'];
const ORDER_STUDENT: QuestionId[] = ['year', 'photo', 'memory', 'skills', 'place', 'linkedin'];

export interface Progress {
  /** One entry for each brick of the gate, laid or not. */
  bricks: boolean[];
  laid: number;
  percent: number;
  /** What is still open, the skipped ones last. */
  open: Question[];
}

/**
 * How far a profile has come. What someone told us while joining counts as well: it is real progress,
 * and people carry on more readily when they have already started (Nunes and Drèze, 2006).
 */
export function profileProgress(profile: UserProfile, skipped: QuestionId[] = []): Progress {
  const order = profile.profileType === 'Student' ? ORDER_STUDENT : ORDER_ALUMNI;
  const base = [Boolean(profile.university), Boolean(profile.department)];
  const done = order.filter((id) => ANSWERED[id](profile));
  const laid = base.filter(Boolean).length + done.length;
  const total = base.length + order.length;
  const left = order.filter((id) => !ANSWERED[id](profile));
  return {
    bricks: Array.from({ length: total }, (_, i) => i < laid),
    laid,
    percent: Math.round((laid / total) * 100),
    open: [...left.filter((id) => !skipped.includes(id)), ...left.filter((id) => skipped.includes(id))].map((id) => QUESTIONS[id](profile)),
  };
}
