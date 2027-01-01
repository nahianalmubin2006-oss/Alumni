import React, { useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { publish } from '../../community/store';
import { clock, JOB_TYPES, problemWith, TOPICS, WAITS, type Entry, type Kind } from '../../community/types';
import { getUniversityInfo } from '../../data/universityInfo';
import { shrinkImage } from '../../utils/shrinkImage';
import { webLink } from '../../utils/webLink';
import { Sheet } from './Sheet';

const TITLE: Record<Kind, string> = { events: 'Bring people together', jobs: 'Share a job', questions: 'Ask a question', memories: 'Add a memory' };
const SEND: Record<Kind, string> = { events: 'Send the event in', jobs: 'Send the job in', questions: 'Ask', memories: 'Put it on the wall' };

const Chips: React.FC<{ options: string[]; value?: string; onPick: (value: string) => void; label: string }> = ({ options, value, onPick, label }) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-2">
    {options.map((option) => <button key={option} type="button" aria-pressed={value === option} onClick={() => onPick(value === option ? '' : option)} className="editor-chip">{option}</button>)}
  </div>
);

export const Compose: React.FC<{ kind: Kind; start?: Partial<Entry>; onClose: () => void; onDone: (entry: Entry) => void }> = ({ kind, start, onClose, onDone }) => {
  const { userProfile, isSuperAdmin } = useAuth();
  const [draft, setDraft] = useState<Partial<Entry>>({ ...(kind === 'jobs' ? { jobType: JOB_TYPES[0], canRefer: false, company: userProfile?.company || '' } : kind === 'events' ? { isOnline: false } : {}), ...start });
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (change: Partial<Entry>) => { setDraft((now) => ({ ...now, ...change })); setProblem(''); };
  const short = getUniversityInfo(userProfile?.university)?.short || 'Campus';
  const batch = userProfile?.graduationYear ? `${short} ${userProfile.graduationYear}` : short;

  const text = (name: 'title' | 'place' | 'link' | 'company' | 'year', label: string, placeholder = '', max = 200) => (
    <label className="block">
      <span className="field-label">{label}</span>
      <input value={draft[name] || ''} onChange={(e) => set({ [name]: e.target.value })} placeholder={placeholder} maxLength={max} inputMode={name === 'year' ? 'numeric' : undefined} className="account-input text-base" />
    </label>
  );
  const long = (label: string, placeholder: string, rows = 4) => (
    <label className="block">
      <span className="field-label">{label}</span>
      <textarea value={draft.text || ''} onChange={(e) => set({ text: e.target.value })} placeholder={placeholder} rows={rows} maxLength={4000} className="account-input text-base leading-relaxed" />
    </label>
  );

  const choosePhoto = async (file?: File) => {
    if (!file) return;
    try {
      let imageUrl = await shrinkImage(file, 1000, 'image/jpeg');
      if (imageUrl.length > 650000) imageUrl = await shrinkImage(file, 640, 'image/jpeg');
      set({ imageUrl });
    } catch {
      setProblem('That picture could not be opened. Try a JPG or PNG.');
    }
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (!userProfile) return;
    const link = webLink(draft.link);
    const found = problemWith(kind, draft) || (draft.link?.trim() && !link ? 'That link does not look like a web address.' : '');
    if (found) return setProblem(found);
    setBusy(true);
    try {
      onDone(await publish(kind, { ...draft, link }, userProfile, isSuperAdmin));
    } catch (error) {
      console.warn('Not saved:', error);
      setProblem('That could not be saved. Check your connection and try again.');
      setBusy(false);
    }
  };

  return (
    <Sheet title={TITLE[kind]} onClose={onClose}>
      <form onSubmit={send} className="editor-form">
        <div className="editor-body compose-body">
          {kind === 'events' && (
            <>
              <Chips label="Ideas" options={[`${batch} reunion`, 'Coffee and talk', 'Iftar together', 'Career talk']} value={draft.title} onPick={(title) => set({ title })} />
              {text('title', 'What is it called?', `e.g. ${batch} reunion`)}
              <label className="block"><span className="field-label">Day and time</span><input type="datetime-local" min={clock()} value={draft.startsAt || ''} onChange={(e) => set({ startsAt: e.target.value.slice(0, 16) })} className="account-input text-base" /></label>
              <div className="segmented" role="group" aria-label="Where"><button type="button" aria-pressed={!draft.isOnline} onClick={() => set({ isOnline: false })}>In person</button><button type="button" aria-pressed={Boolean(draft.isOnline)} onClick={() => set({ isOnline: true, place: '' })}>Online</button></div>
              {!draft.isOnline && text('place', 'Where?', 'e.g. TSC, Dhaka University')}
              {text('link', draft.isOnline ? 'Link to join' : 'Link for more, if there is one', 'https://', 500)}
              {long('What should people know?', 'What to bring, what it costs, who to call.')}
            </>
          )}
          {kind === 'jobs' && (
            <>
              {text('title', 'What is the job?', 'e.g. Junior civil engineer')}
              <div className="grid sm:grid-cols-2 gap-4">{text('company', 'Where?', 'e.g. BRAC', 160)}{text('place', 'City, or remote', 'e.g. Dhaka')}</div>
              <Chips label="Kind of job" options={JOB_TYPES} value={draft.jobType} onPick={(jobType) => set({ jobType })} />
              <button type="button" role="switch" aria-checked={Boolean(draft.canRefer)} onClick={() => set({ canRefer: !draft.canRefer })} className="refer-switch"><span><b className="block">I can put in a word</b>People from your campus may ask you for a referral.</span><i /></button>
              {long('What do they look for?', 'Experience, subject, pay, how to apply.')}
              <div className="grid sm:grid-cols-2 gap-4">{text('link', 'Link to apply', 'https://', 500)}<label className="block"><span className="field-label">Last day to apply</span><input type="date" min={clock().slice(0, 10)} value={draft.closesOn || ''} onChange={(e) => set({ closesOn: e.target.value })} className="account-input text-base" /></label></div>
            </>
          )}
          {kind === 'questions' && (
            <>
              {text('title', 'Your question', 'e.g. How do I find a supervisor in Canada?')}
              <Chips label="What is it about?" options={TOPICS} value={draft.topic} onPick={(topic) => set({ topic })} />
              {long('Anything that helps to answer it', 'Your subject, your year, what you have tried.')}
            </>
          )}
          {kind === 'memories' && (
            <>
              <label className={`photo-pick ${draft.imageUrl ? 'has-photo' : ''}`}>
                {draft.imageUrl ? <img src={draft.imageUrl} alt="The photo you chose" /> : <span><ImagePlus className="w-8 h-8 mx-auto mb-2" />Choose an old photo</span>}
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void choosePhoto(e.target.files?.[0])} />
              </label>
              {text('title', 'What is happening here?', 'e.g. The night before our last exam')}
              {text('year', 'Which year?', 'e.g. 2009', 4)}
              {long('The story, if there is one', 'Who was there? What happened next?', 3)}
              <p className="text-base text-slate-600">Only members can see this. If friends are in the photo, ask them first.</p>
            </>
          )}
        </div>
        <div className="editor-foot">
          {problem && <p role="alert" className="text-base font-semibold text-rose-700 mb-3">{problem}</p>}
          {WAITS(kind) && !isSuperAdmin && <p className="text-base text-slate-600 mb-3">We look at every {kind === 'jobs' ? 'job' : 'event'} before others see it. That keeps scams out.</p>}
          <button type="submit" disabled={busy} className="btn btn-join w-full">{busy ? 'Sending…' : SEND[kind]}</button>
        </div>
      </form>
    </Sheet>
  );
};
