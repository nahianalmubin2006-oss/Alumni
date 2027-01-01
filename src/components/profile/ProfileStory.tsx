import React from 'react';
import { Briefcase, ExternalLink, GraduationCap, MapPin, Pencil } from 'lucide-react';
import logoColors from '../../data/logoColors.json';
import { getUniversityInfo } from '../../data/universityInfo';
import { webLink } from '../../utils/webLink';
import { UniversityLogo } from '../UniversityLogo';
import type { EditPart } from './ProfileEditor';

export interface StoryPerson {
  isStudent?: boolean;
  bio?: string;
  university?: string;
  department?: string;
  degree?: string;
  /** Graduation year, or the year someone studying is in. */
  year?: string;
  jobRole?: string;
  company?: string;
  city?: string;
  country?: string;
  skills?: string[];
  linkedin?: string;
  website?: string;
}

interface ProfileStoryProps {
  person: StoryPerson;
  onNavigate: (page: string, params?: Record<string, string>) => void;
  /** Given on someone's own profile: every part can then be changed where it stands. */
  onEdit?: (part: EditPart) => void;
}

const COLORS = logoColors as Record<string, string>;
const hostOf = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');

/** Someone's story in one picture: the campus they came from, what they do, and where life took them. */
export const ProfileStory: React.FC<ProfileStoryProps> = ({ person, onNavigate, onEdit }) => {
  const short = getUniversityInfo(person.university)?.short;
  const place = [person.city, person.country].filter(Boolean).join(', ');
  const stops: Array<{ part: EditPart; icon: React.ReactNode; when: string; title: string; detail: string; empty: string; open?: () => void }> = [
    {
      part: 'study',
      icon: person.university ? <UniversityLogo name={person.university} size="md" className="story-crest" /> : <GraduationCap className="w-7 h-7" />,
      when: person.isStudent ? person.year || 'Studying' : person.year ? `Class of ${person.year}` : 'Studied',
      title: person.department || '',
      detail: person.university || '',
      empty: 'Where you studied',
      open: person.university ? () => onNavigate('universityDetail', { name: person.university! }) : undefined,
    },
    ...(person.isStudent && !person.jobRole && !person.company ? [] : [{
      part: 'work' as EditPart,
      icon: <Briefcase className="w-7 h-7" />,
      when: 'Work',
      title: person.jobRole || person.company || '',
      detail: person.jobRole ? person.company || '' : '',
      empty: 'What you do',
    }]),
    { part: 'place', icon: <MapPin className="w-7 h-7" />, when: 'Now in', title: person.city || person.country || '', detail: person.city ? person.country || '' : '', empty: 'Where you live' },
  ];
  // A visitor sees only what is there; the owner also sees the open places.
  const shown = onEdit ? stops : stops.filter((stop) => stop.title);
  const skills = (person.skills || []).filter(Boolean);
  const links = [person.linkedin, person.website].map((url) => webLink(url)).filter(Boolean);

  return (
    <div className="story" style={{ ['--campus' as string]: (person.university && COLORS[person.university]) || '#1f45a8' }}>
      {person.bio?.trim() ? (
        <blockquote className={`story-quote ${person.bio.trim().length > 140 ? 'is-long' : ''}`}>
          <p>{person.bio.trim()}</p>
          {onEdit && <button type="button" onClick={() => onEdit('about')} aria-label="Change your words" className="story-pencil"><Pencil className="w-4 h-4" /></button>}
        </blockquote>
      ) : onEdit && (
        <button type="button" onClick={() => onEdit('about')} className="story-quote story-open"><span>Say something about yourself</span></button>
      )}

      {shown.length > 0 && (
        <ol className="story-road" aria-label={`From ${short || 'campus'}${place ? ` to ${place}` : ''}`}>
          {shown.map((stop, index) => {
            const body = (
              <>
                <span className="story-stop-icon">{stop.icon}</span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-500">{stop.when}</span>
                  {stop.title
                    ? <span className="block display text-xl font-bold navy leading-tight break-words">{stop.title}</span>
                    : <span className="block text-base font-semibold text-blue-700">Add {stop.empty.toLowerCase()}</span>}
                  {stop.detail && <span className="block text-base text-slate-600 leading-snug mt-0.5">{stop.detail}</span>}
                </span>
              </>
            );
            const act = onEdit ? () => onEdit(stop.part) : stop.open;
            return (
              <li key={stop.part} className={stop.title ? '' : 'is-open'} style={{ ['--step' as string]: index }}>
                {act
                  ? <button type="button" onClick={act} aria-label={onEdit ? `Change: ${stop.title || stop.empty}` : undefined} className="story-stop">{body}{onEdit && <Pencil className="story-stop-pencil w-4 h-4" aria-hidden="true" />}</button>
                  : <div className="story-stop">{body}</div>}
              </li>
            );
          })}
        </ol>
      )}

      {(skills.length > 0 || onEdit) && (
        <section className="mt-8">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold navy">Ask me about</h2>
            {onEdit && skills.length > 0 && <button type="button" onClick={() => onEdit('skills')} aria-label="Change what people can ask you about" className="story-pencil story-pencil-inline"><Pencil className="w-4 h-4" /></button>}
          </div>
          {skills.length > 0
            ? <ul className="mt-3 flex flex-wrap gap-2">{skills.map((skill, index) => <li key={skill} className="story-skill" style={{ ['--step' as string]: index }}>{skill}</li>)}</ul>
            : <button type="button" onClick={() => onEdit?.('skills')} className="link-more mt-2">Add a few things you know well</button>}
        </section>
      )}

      {(links.length > 0 || onEdit) && (
        <section className="mt-7 flex flex-wrap items-center gap-2.5">
          {links.map((url) => (
            <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary max-w-full"><span className="truncate">{/linkedin\.com/i.test(url) ? 'LinkedIn' : hostOf(url)}</span> <ExternalLink className="w-4 h-4 shrink-0" /></a>
          ))}
          {onEdit && <button type="button" onClick={() => onEdit('links')} className="link-more">{links.length ? 'Change links' : 'Add your LinkedIn or website'}</button>}
        </section>
      )}
    </div>
  );
};
