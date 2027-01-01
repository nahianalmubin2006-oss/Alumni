import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Camera, Check, Eye, Plus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { profileProgress, skillIdeas, type Question, type QuestionId } from '../../member/questions';
import { getUniversityInfo } from '../../data/universityInfo';
import { shrinkImage } from '../../utils/shrinkImage';
import { webLink } from '../../utils/webLink';
import type { UserProfile } from '../../types';
import { Face } from '../Face';
import { GateProgress } from './GateProgress';

const SKIPPED = 'profile-skipped';
const readSkipped = (): QuestionId[] => {
  try {
    const stored = JSON.parse(localStorage.getItem(SKIPPED) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
};

/** One question at a time, with the public profile changing beside it as the answer is typed. */
export const ProfileBuilder: React.FC<{ compact?: boolean }> = ({ compact }) => {
  const { userProfile, updateProfileData } = useAuth();
  const [skipped, setSkipped] = useState<QuestionId[]>(readSkipped);
  const [answer, setAnswer] = useState('');
  const [country, setCountry] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const [thanks, setThanks] = useState('');
  const field = useRef<HTMLInputElement>(null);

  const progress = userProfile ? profileProgress(userProfile, skipped) : null;
  const question: Question | undefined = progress?.open[0];

  useEffect(() => {
    setAnswer('');
    setPicked([]);
    setCountry(userProfile?.country || '');
    setProblem('');
    // Only a new question clears the field, not every change of the profile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question?.id]);

  useEffect(() => {
    if (!thanks) return;
    const timer = window.setTimeout(() => setThanks(''), 6000);
    return () => window.clearTimeout(timer);
  }, [thanks]);

  if (!userProfile || !progress || !userProfile.university) return null;
  if (!question && compact) return null;

  const draftOf = (): Partial<UserProfile> => {
    const text = answer.trim();
    switch (question?.id) {
      case 'year': return !text ? {} : userProfile.profileType === 'Alumni' ? { graduationYear: text } : { studentYear: text };
      case 'job': return text ? { jobRole: text } : {};
      case 'company': return text ? { company: text } : {};
      case 'place': return text ? { city: text, country: country.trim() } : {};
      case 'memory': return text ? { bio: text } : {};
      case 'skills': return picked.length ? { skills: picked } : {};
      case 'linkedin': return text ? { linkedin: text } : {};
      default: return {};
    }
  };
  const draft = draftOf();
  const preview = { ...userProfile, ...draft };

  const save = async (changes: Partial<UserProfile>, said: string) => {
    if (!question) return;
    setSaving(true);
    setProblem('');
    try {
      await updateProfileData(changes);
      setThanks(question.thanks(said));
      navigator.vibrate?.(12);
    } catch {
      setProblem('That could not be saved. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question) return;
    if (Object.keys(draft).length === 0) {
      setProblem(question.id === 'skills' ? 'Pick at least one.' : 'Write something first, or skip this one.');
      return;
    }
    if (question.id === 'year' && userProfile.profileType === 'Alumni' && !/^(19|20)\d\d$/.test(answer.trim())) {
      setProblem('Write a year, such as 2016.');
      return;
    }
    if (question.id === 'linkedin' && !webLink(answer)) {
      setProblem('That does not look like a web address.');
      return;
    }
    void save(draft, question.id === 'place' ? [answer.trim(), country.trim()].filter(Boolean).join(', ') : answer.trim());
  };
  const addPhoto = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      setProblem('Please choose a JPG, PNG or WebP picture.');
      return;
    }
    setSaving(true);
    try {
      await save({ photoUrl: await shrinkImage(file, 256, 'image/jpeg') }, '');
    } catch {
      setProblem('That picture could not be read. Please try another one.');
      setSaving(false);
    }
  };
  const skip = () => {
    if (!question) return;
    const next = [...skipped.filter((id) => id !== question.id), question.id];
    setSkipped(next);
    setThanks('');
    try {
      localStorage.setItem(SKIPPED, JSON.stringify(next));
    } catch {
      // Without storage the question simply comes back next time.
    }
  };
  const pick = (skill: string) => {
    const text = skill.trim().slice(0, 50);
    if (!text) return;
    setPicked((now) => now.includes(text) ? now.filter((s) => s !== text) : now.length < 5 ? [...now, text] : now);
    setAnswer('');
  };
  const useIdea = (idea: string) => {
    setAnswer(idea);
    field.current?.focus();
  };

  const left = progress.bricks.length - progress.laid;

  return (
    <section className={`builder ${compact ? 'builder-compact' : ''}`} aria-label="Build your profile">
      <div className="builder-gate">
        <GateProgress bricks={progress.bricks} photo={userProfile.photoUrl} />
        <p className="display text-2xl font-bold leading-tight">{question ? `${progress.laid} of ${progress.bricks.length}` : 'You are home'}</p>
        <p className="text-sm text-white/80">
          {!question ? 'Your gate is finished.' : left === 1 ? 'One more and your gate is finished.' : `${left} more to finish your gate`}
        </p>
      </div>

      <div className="builder-body">
        <p role="status" className={`builder-thanks ${thanks ? 'is-shown' : ''}`}>{thanks && <><Check className="w-5 h-5 shrink-0" /> {thanks}</>}</p>

        {question ? (
          <form key={question.id} onSubmit={submit} className="builder-question">
            <h2 className="display text-2xl sm:text-3xl font-bold leading-tight text-balance">{question.ask}</h2>
            <p className="mt-2 text-base text-white/80">{question.why}</p>

            {question.id === 'photo' ? (
              <label className="btn btn-join mt-5 cursor-pointer">
                <Camera className="w-5 h-5" /> {saving ? 'Saving…' : 'Choose a photo'}
                <input type="file" accept="image/jpeg,image/png,image/webp" disabled={saving} className="sr-only" onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
            ) : question.id === 'skills' ? (
              <>
                <div className="mt-5 flex flex-wrap gap-2">
                  {[...new Set([...skillIdeas(userProfile.department), ...picked])].map((skill) => (
                    <button key={skill} type="button" aria-pressed={picked.includes(skill)} onClick={() => pick(skill)} className="builder-chip">
                      {picked.includes(skill) ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />} {skill}
                    </button>
                  ))}
                </div>
                <input
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && answer.trim()) { e.preventDefault(); pick(answer); } }}
                  onBlur={() => pick(answer)}
                  maxLength={50}
                  aria-label="Another thing people can ask you about"
                  placeholder={question.placeholder}
                  className="account-input builder-input mt-3"
                />
              </>
            ) : question.id === 'place' ? (
              <div className="mt-5 grid grid-cols-2 gap-2">
                <input ref={field} value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={80} aria-label="City" placeholder="City" autoComplete="address-level2" className="account-input builder-input" />
                <input value={country} onChange={(e) => setCountry(e.target.value)} maxLength={80} aria-label="Country" placeholder="Country" autoComplete="country-name" className="account-input builder-input" />
              </div>
            ) : (
              <>
                <input
                  ref={field}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  maxLength={question.id === 'memory' ? 400 : 160}
                  inputMode={question.id === 'linkedin' ? 'url' : question.id === 'year' && userProfile.profileType === 'Alumni' ? 'numeric' : 'text'}
                  aria-label={question.ask}
                  placeholder={question.placeholder}
                  className="account-input builder-input mt-5"
                />
                {question.ideas && !answer && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {question.ideas.map((idea) => <button key={idea} type="button" onClick={() => useIdea(idea)} className="builder-chip">{idea.trim()}{idea.endsWith(' ') && '…'}</button>)}
                  </div>
                )}
              </>
            )}

            {problem && <p role="alert" className="mt-3 text-base font-semibold text-marigold">{problem}</p>}
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
              {question.id !== 'photo' && <button type="submit" disabled={saving} className="btn btn-join">{saving ? 'Saving…' : 'Add it'} {!saving && <ArrowRight className="w-4 h-4" />}</button>}
              {progress.open.length > 1 && <button type="button" onClick={skip} disabled={saving} className="builder-skip">Not now</button>}
              <span className="inline-flex items-center gap-1.5 text-sm text-white/70"><Eye className="w-4 h-4" /> {userProfile.publicDirectoryVisible === false ? 'Hidden, like the rest of your profile' : userProfile.profileType === 'Student' ? 'Members can see this' : 'Everyone can see this'}</span>
            </div>
          </form>
        ) : (
          <div className="builder-question">
            <h2 className="display text-2xl sm:text-3xl font-bold leading-tight">Nobody will miss you now.</h2>
            <p className="mt-2 text-base text-white/80">Everything a batchmate needs to find you is here. Change it whenever life changes.</p>
          </div>
        )}

        {!compact && (
          <div className="builder-preview" aria-label="How others see you">
            <p className="text-sm font-semibold text-white/75">How others see you</p>
            <div className="builder-card">
              <Face key={preview.photoUrl || 'none'} name={preview.name} photo={preview.photoUrl} className="w-14 h-14 text-lg" />
              <div className="min-w-0 flex-1">
                <p className="font-bold leading-snug">{preview.name}</p>
                <p className={`text-sm leading-snug ${draft.jobRole || draft.company ? 'is-draft' : ''}`}>{[preview.jobRole, preview.company].filter(Boolean).join(', ') || (userProfile.profileType === 'Alumni' && <span className="builder-blank">What you do</span>)}</p>
                <p className="text-sm text-slate-500">
                  {[preview.department, getUniversityInfo(preview.university)?.short || preview.university, preview.profileType === 'Alumni' ? preview.graduationYear && `class of ${preview.graduationYear}` : preview.studentYear].filter(Boolean).join(', ')}
                  {preview.city && <span className={draft.city ? 'is-draft' : ''}>{`, ${[preview.city, preview.country].filter(Boolean).join(', ')}`}</span>}
                </p>
                {preview.bio?.trim() && <p className={`text-sm mt-1.5 line-clamp-3 ${draft.bio ? 'is-draft' : ''}`}>“{preview.bio.trim()}”</p>}
                {Boolean(preview.skills?.length) && <p className={`text-sm mt-1.5 ${draft.skills ? 'is-draft' : ''}`}>Ask about: {preview.skills!.join(', ')}</p>}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
