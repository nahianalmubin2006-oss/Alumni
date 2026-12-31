import React from 'react';
import { ArrowRight, Check, Plus, X } from 'lucide-react';
import { AlumniRecord, UserProfile } from '../../types';

export type EditSection = 'visuals' | 'academic' | 'career' | 'skills' | 'bio';
type Navigate = (page: string, params?: Record<string, string>) => void;

export interface ProfileStep {
  label: string;
  done: boolean;
  section: EditSection;
}

/** The details batchmates look for. Drives both the percentage and the to-do list. */
export function getProfileSteps(profile: UserProfile): ProfileStep[] {
  const isAlumni = profile.profileType === 'Alumni';
  return [
    { label: 'University and department', done: Boolean(profile.university && profile.department), section: 'academic' },
    { label: 'Add a photo', done: Boolean(profile.photoUrl), section: 'visuals' },
    isAlumni
      ? { label: 'Add your job', done: Boolean(profile.jobRole || profile.company), section: 'career' }
      : { label: 'Add your current year', done: Boolean(profile.studentYear), section: 'academic' },
    { label: 'Write a short bio', done: Boolean(profile.bio?.trim()), section: 'bio' },
    { label: 'Add your skills', done: Boolean(profile.skills?.length), section: 'skills' },
    { label: 'Link your LinkedIn', done: Boolean(profile.linkedin), section: 'career' },
  ];
}

export const ProfileProgress: React.FC<{ profile: UserProfile; onEdit: (section: EditSection) => void }> = ({
  profile,
  onEdit,
}) => {
  const steps = getProfileSteps(profile);
  const remaining = steps.filter((step) => !step.done);
  if (remaining.length === 0) return null;
  const percent = Math.round(((steps.length - remaining.length) / steps.length) * 100);

  return (
    <section className="card p-5 sm:p-6" aria-label="Finish your profile">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-black navy">Help batchmates recognise you</h2>
        <span className="text-sm font-bold text-blue-700 shrink-0">{percent}% done</span>
      </div>
      <div
        role="progressbar"
        aria-label="Profile completion"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 rounded-full bg-slate-100 mt-3 overflow-hidden"
      >
        <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${percent}%` }} />
      </div>
      <div className="flex flex-wrap gap-2 mt-4">
        {remaining.map((step) => (
          <button
            key={step.label}
            type="button"
            onClick={() => onEdit(step.section)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" /> {step.label}
          </button>
        ))}
      </div>
    </section>
  );
};

const Section: React.FC<{ title: string; onEdit?: () => void; children: React.ReactNode }> = ({ title, onEdit, children }) => (
  <section className="card p-5 sm:p-6">
    <div className="flex items-center justify-between gap-3 mb-4">
      <h2 className="text-lg font-black navy">{title}</h2>
      {onEdit && (
        <button type="button" onClick={onEdit} aria-label={`Edit ${title}`} className="text-sm font-bold text-blue-600 hover:underline cursor-pointer">
          Edit
        </button>
      )}
    </div>
    {children}
  </section>
);

const Details: React.FC<{ rows: Array<[string, React.ReactNode]> }> = ({ rows }) => (
  <dl className="divide-y divide-slate-100">
    {rows.map(([label, value]) => (
      <div key={label} className="grid sm:grid-cols-3 gap-x-4 gap-y-0.5 py-3 first:pt-0 last:pb-0">
        <dt className="text-sm text-slate-500">{label}</dt>
        <dd className="sm:col-span-2 text-sm font-semibold text-slate-900 break-words min-w-0">
          {value || <span className="font-normal text-slate-400">Not added yet</span>}
        </dd>
      </div>
    ))}
  </dl>
);

const Toggle: React.FC<{ label: string; hint: string; checked: boolean; onChange: () => void }> = ({ label, hint, checked, onChange }) => (
  <button type="button" role="switch" aria-checked={checked} onClick={onChange} className="w-full flex items-center justify-between gap-4 text-left cursor-pointer">
    <span className="min-w-0">
      <span className="block text-sm font-bold text-slate-900">{label}</span>
      <span className="block text-sm text-slate-500 mt-0.5">{hint}</span>
    </span>
    <span className={`relative w-11 h-6 rounded-full shrink-0 transition-colors ${checked ? 'bg-blue-600' : 'bg-slate-300'}`}>
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-[#fff] shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </span>
  </button>
);

const externalUrl = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);
const ExternalValue: React.FC<{ url: string }> = ({ url }) => (
  <a href={externalUrl(url)} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline break-all">
    {url.replace(/^https?:\/\/(www\.)?/i, '')}
  </a>
);

const PersonRow: React.FC<{ person: AlumniRecord; onNavigate: Navigate }> = ({ person, onNavigate }) => (
  <button
    type="button"
    onClick={() => onNavigate('alumniProfile', { id: person.id, name: person.name })}
    className="w-full flex items-center gap-3 p-2 -mx-2 rounded-xl text-left hover:bg-slate-50 transition cursor-pointer min-w-0"
  >
    <span className="avatar w-11 h-11 rounded-full overflow-hidden shrink-0 flex items-center justify-center text-sm font-bold">
      {person.photoUrl ? (
        <img src={person.photoUrl} alt="" className="w-full h-full object-cover" />
      ) : (
        person.name.split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 2)
      )}
    </span>
    <span className="min-w-0">
      <span className="block text-sm font-bold text-slate-900 truncate">{person.name}</span>
      <span className="block text-sm text-slate-500 truncate">
        {[person.jobRole, person.company].filter(Boolean).join(', ') || `Class of ${person.graduationYear || person.batch || 'unknown'}`}
      </span>
    </span>
  </button>
);

/** Students are grouped by the year they expect to finish. */
const batchYearOf = (profile: UserProfile) =>
  (profile.profileType === 'Alumni' ? profile.graduationYear : profile.expectedGraduation) || '';

const yearOf = (person: AlumniRecord) => String(person.graduationYear || person.batch || '');

interface OverviewProps {
  profile: UserProfile;
  peers: AlumniRecord[];
  skills: string[];
  newSkill: string;
  onNewSkillChange: (value: string) => void;
  onAddSkill: () => void;
  onRemoveSkill: (skill: string) => void;
  mentorshipOpen: boolean;
  onToggleMentorship: () => void;
  isPublic: boolean;
  onTogglePublic: () => void;
  onEdit: (section: EditSection) => void;
  onRequestVerification: () => void;
  onShowBatchmates: () => void;
  onNavigate: Navigate;
}

export const ProfileOverview: React.FC<OverviewProps> = ({
  profile,
  peers,
  skills,
  newSkill,
  onNewSkillChange,
  onAddSkill,
  onRemoveSkill,
  mentorshipOpen,
  onToggleMentorship,
  isPublic,
  onTogglePublic,
  onEdit,
  onRequestVerification,
  onShowBatchmates,
  onNavigate,
}) => {
  const isAlumni = profile.profileType === 'Alumni';
  const batchYear = batchYearOf(profile);
  const sameYear = peers.filter((p) => batchYear && yearOf(p) === batchYear);
  const preview = (sameYear.length > 0 ? sameYear : peers).slice(0, 5);

  return (
    <div className="grid lg:grid-cols-3 gap-5 items-start">
      <div className="lg:col-span-2 space-y-5">
        <Section title="About" onEdit={() => onEdit('bio')}>
          {profile.bio?.trim() ? (
            <p className="text-base text-slate-700 leading-relaxed whitespace-pre-line break-words">{profile.bio}</p>
          ) : (
            <p className="text-sm text-slate-500">
              Two lines are enough: what you do now, and what you remember most from campus.
            </p>
          )}
        </Section>

        <Section title="Work" onEdit={() => onEdit('career')}>
          <Details
            rows={[
              ['Role', profile.jobRole],
              ['Company', profile.company],
              ['Location', [profile.city, profile.country].filter(Boolean).join(', ')],
              ['LinkedIn', profile.linkedin && <ExternalValue url={profile.linkedin} />],
              ...(profile.portfolioUrl ? [['Website', <ExternalValue url={profile.portfolioUrl} />] as [string, React.ReactNode]] : []),
            ]}
          />
        </Section>

        <Section title="Education" onEdit={() => onEdit('academic')}>
          <Details
            rows={[
              ['University', profile.university],
              ['Department', profile.department],
              ['Degree', profile.degreeTitle || profile.educationLevel],
              isAlumni ? ['Graduated', profile.graduationYear] : ['Current year', profile.studentYear],
              ...(!isAlumni ? [['Expected graduation', profile.expectedGraduation] as [string, React.ReactNode]] : []),
              ['Student ID', profile.studentId],
            ]}
          />
        </Section>

        <Section title="Skills">
          {skills.length > 0 && (
            <ul className="flex flex-wrap gap-2 mb-4">
              {skills.map((skill) => (
                <li key={skill} className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-xl bg-slate-100 text-sm font-semibold text-slate-800">
                  {skill}
                  <button type="button" onClick={() => onRemoveSkill(skill)} aria-label={`Remove ${skill}`} className="p-0.5 rounded text-slate-400 hover:text-rose-600 cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onAddSkill();
            }}
            className="flex gap-2"
          >
            <input
              value={newSkill}
              onChange={(e) => onNewSkillChange(e.target.value)}
              maxLength={50}
              aria-label="New skill"
              placeholder="e.g. Data analysis"
              className="account-input text-sm min-w-0"
            />
            <button type="submit" disabled={!newSkill.trim()} className="px-5 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition cursor-pointer">
              Add
            </button>
          </form>
        </Section>
      </div>

      <div className="space-y-5">
        {preview.length > 0 && (
          <Section title={sameYear.length > 0 ? 'Your batch' : 'Your department'}>
            <div className="space-y-1">
              {preview.map((person) => (
                <PersonRow key={person.id} person={person} onNavigate={onNavigate} />
              ))}
            </div>
            <button type="button" onClick={onShowBatchmates} className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-blue-600 hover:underline cursor-pointer">
              See all {peers.length} from your department <ArrowRight className="w-4 h-4" />
            </button>
          </Section>
        )}

        <Section title="Visibility">
          <div className="space-y-5">
            <Toggle
              label="Show me in the directory"
              hint={isPublic ? 'Batchmates can find you.' : 'You are hidden from search.'}
              checked={isPublic}
              onChange={onTogglePublic}
            />
            {isAlumni && (
              <Toggle
                label="Open to mentoring"
                hint={mentorshipOpen ? 'Students can ask you for advice.' : 'Students cannot send requests.'}
                checked={mentorshipOpen}
                onChange={onToggleMentorship}
              />
            )}
          </div>
        </Section>

        {isAlumni && (
          <Section title="Verified badge">
            {profile.isVerifiedAlumni ? (
              <p className="flex items-start gap-2 text-sm text-slate-700">
                <Check className="w-5 h-5 text-emerald-600 shrink-0" /> Your degree has been checked by an administrator.
              </p>
            ) : (
              <>
                <p className="text-sm text-slate-500">Send a link to your certificate or transcript to get a badge next to your name.</p>
                <button type="button" onClick={onRequestVerification} className="mt-3 w-full px-4 py-2.5 rounded-xl text-sm font-bold text-slate-700 border border-slate-200 hover:border-blue-400 hover:text-blue-700 transition cursor-pointer">
                  Request verification
                </button>
              </>
            )}
          </Section>
        )}
      </div>
    </div>
  );
};

interface BatchmatesProps {
  profile: UserProfile;
  peers: AlumniRecord[];
  onToggleFollow: (university: string) => void;
  onNavigate: Navigate;
}

export const ProfileBatchmates: React.FC<BatchmatesProps> = ({ profile, peers, onToggleFollow, onNavigate }) => {
  const [showAll, setShowAll] = React.useState(false);
  const batchYear = batchYearOf(profile);
  const sameYear = peers.filter((p) => batchYear && yearOf(p) === batchYear);
  const others = peers.filter((p) => !sameYear.includes(p));
  const followed = profile.followedUniversities || [];
  const grid = 'grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-2';

  return (
    <div className="space-y-5">
      {batchYear && (
        <Section title={`Class of ${batchYear}`}>
          {sameYear.length > 0 ? (
            <div className={grid}>
              {sameYear.map((p) => <PersonRow key={p.id} person={p} onNavigate={onNavigate} />)}
            </div>
          ) : (
            <p className="text-sm text-slate-500">You are the first from your batch. Share your profile to bring the others in.</p>
          )}
        </Section>
      )}

      {others.length > 0 && (
        <Section title="Other batches in your department">
          <div className={grid}>
            {(showAll ? others : others.slice(0, 12)).map((p) => <PersonRow key={p.id} person={p} onNavigate={onNavigate} />)}
          </div>
          {others.length > 12 && !showAll && (
            <button type="button" onClick={() => setShowAll(true)} className="mt-4 text-sm font-bold text-blue-600 hover:underline cursor-pointer">
              Show all {others.length}
            </button>
          )}
        </Section>
      )}

      <Section title="Universities you follow">
        {followed.length > 0 ? (
          <ul className="divide-y divide-slate-100">
            {followed.map((name) => (
              <li key={name} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <button type="button" onClick={() => onNavigate('universityDetail', { name })} className="text-sm font-semibold text-slate-900 hover:text-blue-700 text-left cursor-pointer">
                  {name}
                </button>
                <button type="button" onClick={() => onToggleFollow(name)} className="text-sm font-bold text-slate-500 hover:text-rose-600 cursor-pointer">
                  Unfollow
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500">You do not follow any universities yet.</p>
            <button type="button" onClick={() => onNavigate('universities')} className="text-sm font-bold text-blue-600 hover:underline cursor-pointer">
              Browse universities
            </button>
          </div>
        )}
      </Section>
    </div>
  );
};
