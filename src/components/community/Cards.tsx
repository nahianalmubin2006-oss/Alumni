import React, { useState } from 'react';
import { CalendarPlus, Check, ExternalLink, Heart, MapPin, MessageCircle, Video } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { setMine } from '../../community/store';
import { calendarLink, daysUntil, isOver, whenText, type Entry } from '../../community/types';
import { throwCaps } from '../../motion/throwCaps';
import { webLink } from '../../utils/webLink';
import { Face } from '../Face';
import { Answers, By, Menu, ShareButton, shortName, useFaces, type Navigate } from './Pieces';

export interface CardProps {
  entry: Entry;
  onNavigate: Navigate;
  pass: () => Promise<boolean>;
  onChange: (entry: Entry) => void;
  onGone: () => void;
  /** The only one on the page, with everything unfolded. */
  alone?: boolean;
}

/** Puts someone on the list, or takes them off. The button answers at once and goes back if saving fails. */
function useJoin({ entry, pass, onChange }: CardProps) {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || '';
  const on = entry.people.includes(uid);
  const toggle = async (event?: React.MouseEvent) => {
    const button = event?.currentTarget;
    if (!(await pass()) || !uid) return;
    const people = on ? entry.people.filter((one) => one !== uid) : [...entry.people, uid];
    onChange({ ...entry, people });
    if (!on && entry.kind === 'events') throwCaps(button);
    setMine(entry, uid, !on).catch(() => onChange(entry));
  };
  return { on, toggle };
}

const useTalk = ({ entry, onChange, alone }: CardProps) => {
  const [open, setOpen] = useState(Boolean(alone));
  return { open, setOpen, answered: (uid: string) => !entry.answeredBy.includes(uid) && onChange({ ...entry, answeredBy: [...entry.answeredBy, uid] }) };
};

const Waiting: React.FC<{ entry: Entry }> = ({ entry }) => (entry.status === 'PENDING' ? <p className="waiting-note">Only you can see this. It goes online once we have looked at it.</p> : null);

const EventCard: React.FC<CardProps> = (props) => {
  const { entry, onNavigate, pass, onChange, onGone, alone } = props;
  const faces = useFaces();
  const { on, toggle } = useJoin(props);
  const talk = useTalk(props);
  const over = isOver(entry);
  const days = daysUntil(entry.startsAt || '');
  const date = new Date(`${entry.startsAt}:00Z`);
  const known = entry.people.map((uid) => faces.get(uid)).filter((person) => person !== undefined);
  const link = webLink(entry.link);
  const when = `${whenText(entry.startsAt)}${entry.isOnline ? ' (Bangladesh time)' : ''}`;
  return (
    <article className={`card entry event-card ${over || entry.closed ? 'is-past' : ''}`}>
      <Waiting entry={entry} />
      <div className="event-top">
        <div className="event-day" aria-hidden="true"><span>{date.toLocaleString('en', { month: 'short', timeZone: 'UTC' })}</span><b className="display">{date.getUTCDate()}</b></div>
        <div className="min-w-0 flex-1">
          <h2 className={`display font-bold navy leading-tight ${alone ? 'text-3xl sm:text-4xl' : 'text-2xl'}`}>{alone ? entry.title : <button type="button" onClick={() => onNavigate('events', { id: entry.id })} className="entry-title">{entry.title}</button>}</h2>
          <p className="mt-1.5 text-base font-semibold text-slate-700">{when}</p>
          <p className="mt-0.5 flex items-start gap-1.5 text-base text-slate-600">{entry.isOnline ? <><Video className="w-5 h-5 shrink-0 mt-0.5" /> Online</> : <><MapPin className="w-5 h-5 shrink-0 mt-0.5" /> {entry.place}</>}</p>
        </div>
        <Menu entry={entry} onGone={onGone} onChanged={onChange} />
      </div>
      {entry.closed ? <p className="entry-flag">This has been called off</p> : !over && days <= 7 && <p className="entry-flag is-soon">{days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`}</p>}
      {entry.text && <p className={`entry-text ${alone ? '' : 'line-clamp-3'}`}>{entry.text}</p>}
      {entry.people.length > 0 && (
        <div className="going">
          {known.slice(0, 7).map((person) => <Face key={person.id} name={person.name} photo={person.photoUrl} className="w-9 h-9 text-sm" />)}
          <span><b key={entry.people.length} className="going-count">{entry.people.length}</b> {over ? (entry.people.length === 1 ? 'person came' : 'people came') : entry.people.length === 1 ? 'person is coming' : 'people are coming'}</span>
        </div>
      )}
      {entry.status === 'PUBLISHED' && !over && !entry.closed && (
        <div className="entry-actions">
          <button type="button" onClick={toggle} aria-pressed={on} className={on ? 'btn btn-primary' : 'btn btn-join'}>{on ? <><Check className="w-5 h-5" /> You are coming</> : 'I am coming'}</button>
          <ShareButton entry={entry} words={`${entry.title}\n${when}${entry.place ? `, ${entry.place}` : ''}`} />
          {(alone || on) && <a href={calendarLink(entry, `${window.location.origin}/events?id=${entry.id}`)} target="_blank" rel="noopener noreferrer" className="btn btn-secondary"><CalendarPlus className="w-4 h-4" /> Calendar</a>}
          {link && <a href={link} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-secondary">{entry.isOnline ? 'Join link' : 'More'} <ExternalLink className="w-4 h-4" /></a>}
        </div>
      )}
      <div className="entry-foot"><By entry={entry} onNavigate={onNavigate} small />{entry.status === 'PUBLISHED' && !alone && <button type="button" aria-expanded={talk.open} onClick={() => talk.setOpen(!talk.open)} className="talk-button"><MessageCircle className="w-5 h-5" /> Talk{entry.answeredBy.length > 0 && <b>{entry.answeredBy.length}</b>}</button>}</div>
      {talk.open && entry.status === 'PUBLISHED' && <Answers entry={entry} pass={pass} onNavigate={onNavigate} prompt="Ask the organiser something" onAnswered={talk.answered} />}
    </article>
  );
};

const JobCard: React.FC<CardProps> = ({ entry, onNavigate, onChange, onGone, alone }) => {
  const person = useFaces().get(entry.authorId);
  const over = isOver(entry);
  const days = entry.closesOn ? daysUntil(entry.closesOn) : 99;
  const link = webLink(entry.link);
  return (
    <article className={`card entry ${over ? 'is-past' : ''}`}>
      <Waiting entry={entry} />
      <div className="event-top">
        <span className="job-mark display" aria-hidden="true">{(entry.company || '?')[0].toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <h2 className={`display font-bold navy leading-tight ${alone ? 'text-3xl' : 'text-xl'}`}>{alone ? entry.title : <button type="button" onClick={() => onNavigate('jobs', { id: entry.id })} className="entry-title">{entry.title}</button>}</h2>
          <p className="mt-1 text-base text-slate-700"><b>{entry.company}</b>{entry.place && `, ${entry.place}`}</p>
        </div>
        <Menu entry={entry} onGone={onGone} onChanged={onChange} />
      </div>
      <div className="grad-tags">
        {entry.canRefer && <span className="is-mentor">{shortName(entry.authorUniversity)} {entry.authorYear} can put in a word</span>}
        {entry.jobType && <span>{entry.jobType}</span>}
        {over ? <span>{entry.closed ? 'Filled' : 'Closed'}</span> : entry.closesOn && <span>{days <= 0 ? 'Last day today' : days === 1 ? 'One day left' : `${days} days left`}</span>}
      </div>
      {entry.text && <p className={`entry-text ${alone ? '' : 'line-clamp-3'}`}>{entry.text}</p>}
      {entry.status === 'PUBLISHED' && !over && (
        <div className="entry-actions">
          {link && <a href={link} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-primary">Apply <ExternalLink className="w-4 h-4" /></a>}
          {person && <button type="button" onClick={() => onNavigate('alumniProfile', { id: person.id, name: person.name })} className={link ? 'btn btn-secondary' : 'btn btn-primary'}><MessageCircle className="w-4 h-4" /> Write to {entry.authorName.split(' ')[0]}</button>}
          <ShareButton entry={entry} words={`${entry.title}, ${entry.company}`} />
        </div>
      )}
      {alone && <p className="mt-4 text-sm text-slate-500">Never pay anyone to get a job. If someone asks for money, report it from the menu in the corner.</p>}
      <div className="entry-foot"><By entry={entry} onNavigate={onNavigate} small /></div>
    </article>
  );
};

const QuestionCard: React.FC<CardProps> = (props) => {
  const { entry, onNavigate, pass, onGone, alone } = props;
  const { on, toggle } = useJoin(props);
  const talk = useTalk(props);
  const count = entry.answeredBy.length;
  return (
    <article className="card entry">
      <div className="flex items-start justify-between gap-2"><By entry={entry} onNavigate={onNavigate} /><Menu entry={entry} onGone={onGone} /></div>
      <h2 className={`display font-bold navy leading-snug mt-4 ${alone ? 'text-3xl' : 'text-xl sm:text-2xl'}`}>{alone ? entry.title : <button type="button" onClick={() => onNavigate('questions', { id: entry.id })} className="entry-title">{entry.title}</button>}</h2>
      {entry.text && <p className={`entry-text ${alone ? '' : 'line-clamp-3'}`}>{entry.text}</p>}
      {entry.topic && <div className="grad-tags"><span>{entry.topic}</span></div>}
      <div className="entry-actions">
        <button type="button" aria-expanded={talk.open} onClick={() => talk.setOpen(!talk.open)} className={count ? 'btn btn-secondary' : 'btn btn-join'}><MessageCircle className="w-4 h-4" /> {count === 0 ? 'Be the first to answer' : count === 1 ? 'One person answered' : `${count} people answered`}</button>
        <button type="button" onClick={toggle} aria-pressed={on} className={`btn ${on ? 'btn-primary' : 'btn-secondary'}`}>{on && <Check className="w-4 h-4" />} Same question{entry.people.length > 0 && <b key={entry.people.length} className="going-count">{entry.people.length}</b>}</button>
        <ShareButton entry={entry} words={entry.title} />
      </div>
      {talk.open && <Answers entry={entry} pass={pass} onNavigate={onNavigate} prompt="What do you know about this?" onAnswered={talk.answered} />}
    </article>
  );
};

const MemoryCard: React.FC<CardProps> = (props) => {
  const { entry, onNavigate, pass, onGone } = props;
  const { on, toggle } = useJoin(props);
  const talk = useTalk(props);
  return (
    <article className="memory">
      {entry.imageUrl?.startsWith('data:image/jpeg') && <img src={entry.imageUrl} alt={entry.title} loading="lazy" />}
      <div className="memory-words">
        {entry.year && <p className="memory-year display">{entry.year}</p>}
        <h2 className="display text-xl font-bold leading-snug">{entry.title}</h2>
        {entry.text && <p className="mt-1.5 text-base leading-relaxed whitespace-pre-line">{entry.text}</p>}
        <div className="memory-foot">
          <By entry={entry} onNavigate={onNavigate} small />
          <span className="flex items-center">
            <button type="button" onClick={toggle} aria-pressed={on} aria-label={`${on ? 'Take back your heart' : 'Give a heart'}, ${entry.people.length} so far`} className="heart"><Heart className={`w-6 h-6 ${on ? 'fill-current' : ''}`} />{entry.people.length > 0 && <b>{entry.people.length}</b>}</button>
            <button type="button" aria-expanded={talk.open} aria-label="What others remember" onClick={() => talk.setOpen(!talk.open)} className="heart is-talk"><MessageCircle className="w-6 h-6" />{entry.answeredBy.length > 0 && <b>{entry.answeredBy.length}</b>}</button>
            <Menu entry={entry} onGone={onGone} />
          </span>
        </div>
        {talk.open && <Answers entry={entry} pass={pass} onNavigate={onNavigate} prompt="What do you remember?" onAnswered={talk.answered} />}
      </div>
    </article>
  );
};

const CARDS = { events: EventCard, jobs: JobCard, questions: QuestionCard, memories: MemoryCard };
export const EntryCard: React.FC<CardProps> = (props) => {
  const Card = CARDS[props.entry.kind];
  return <Card {...props} />;
};
