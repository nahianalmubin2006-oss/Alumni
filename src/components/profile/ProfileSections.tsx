import React from 'react';
import { unitOf } from '../../data/faculties';
import { Check, LogOut } from 'lucide-react';
import { BatchLink } from '../member/BatchLink';
import type { EditPart } from './ProfileEditor';
import { Journey } from './Journey';
import { ProfileStory } from './ProfileStory';
import { Face } from '../Face';
import { AlumniRecord, UserProfile } from '../../types';

type Navigate = (page: string, params?: Record<string, string>) => void;

const Section: React.FC<{ title: string; onEdit?: () => void; children: React.ReactNode }> = ({ title, onEdit, children }) => (
  <section className="card p-5 sm:p-6">
    <div className="flex items-center justify-between gap-3 mb-4">
      <h2 className="display text-xl font-bold navy">{title}</h2>
      {onEdit && (
        <button type="button" onClick={onEdit} aria-label={`Edit ${title}`} className="text-sm font-bold text-blue-600 hover:underline cursor-pointer">
          Edit
        </button>
      )}
    </div>
    {children}
  </section>
);

const Toggle: React.FC<{ label: string; hint: string; checked: boolean; onChange: () => void }> = ({ label, hint, checked, onChange }) => (
  <button type="button" role="switch" aria-checked={checked} onClick={onChange} className="w-full flex items-center justify-between gap-4 text-left cursor-pointer">
    <span className="min-w-0">
      <span className="block text-base font-bold text-slate-900">{label}</span>
      <span className="block text-base text-slate-600 mt-0.5">{hint}</span>
    </span>
    <span className={`relative w-11 h-6 rounded-full shrink-0 transition-colors ${checked ? 'bg-blue-600' : 'bg-slate-300'}`}>
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-[#fff] shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </span>
  </button>
);

const PersonRow: React.FC<{ person: AlumniRecord; onNavigate: Navigate }> = ({ person, onNavigate }) => (
  <button
    type="button"
    onClick={() => onNavigate('alumniProfile', { id: person.id, name: person.name })}
    className="w-full flex items-center gap-3 p-2 -mx-2 rounded-xl text-left hover:bg-slate-50 transition cursor-pointer min-w-0"
  >
    <Face name={person.name} photo={person.photoUrl} className="w-11 h-11 text-sm" />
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
  mentorshipOpen: boolean;
  onToggleMentorship: () => void;
  isPublic: boolean;
  onTogglePublic: () => void;
  onEdit: (part: EditPart) => void;
  onRequestVerification: () => void;
  onLogout: () => void;
  onNavigate: Navigate;
}

export const ProfileOverview: React.FC<OverviewProps> = ({
  profile, mentorshipOpen, onToggleMentorship, isPublic, onTogglePublic, onEdit, onRequestVerification, onLogout, onNavigate,
}) => {
  const isAlumni = profile.profileType === 'Alumni';
  return (
    <div className="space-y-5">
      <Journey
        name={profile.name} ids={[profile.uid, profile.id]} university={profile.university} city={profile.city} country={profile.country}
        year={isAlumni ? profile.graduationYear : undefined} onAddPlace={() => onEdit('place')}
      />
      <section className="card p-5 sm:p-8" aria-label="About you">
        <ProfileStory
          person={{
            isStudent: !isAlumni, bio: profile.bio, university: profile.university, department: profile.department, degree: profile.degreeTitle,
            year: isAlumni ? profile.graduationYear : profile.studentYear, jobRole: profile.jobRole, company: profile.company,
            city: profile.city, country: profile.country, skills: profile.skills, linkedin: profile.linkedin, website: profile.portfolioUrl,
          }}
          onEdit={onEdit}
          onNavigate={onNavigate}
        />
      </section>

      {profile.university && <BatchLink onOpen={() => onNavigate('my-batch')} />}

      <details className="card profile-settings">
        <summary>Privacy and account</summary>
        <div className="space-y-6 px-5 sm:px-8 pb-6">
          <Toggle label="Show me in the directory" hint={isPublic ? 'Batchmates can find you.' : 'You are hidden from search.'} checked={isPublic} onChange={onTogglePublic} />
          {isAlumni && <Toggle label="Open to mentoring" hint={mentorshipOpen ? 'Students can ask you for advice.' : 'Students cannot send requests.'} checked={mentorshipOpen} onChange={onToggleMentorship} />}
          {isAlumni && (
            <div>
              <p className="text-base font-bold text-slate-900">Verified badge</p>
              {profile.isVerifiedAlumni
                ? <p className="flex items-start gap-2 text-base text-slate-600 mt-1"><Check className="w-5 h-5 text-emerald-600 shrink-0" /> An administrator has checked your degree.</p>
                : <><p className="text-base text-slate-600 mt-1">Send a link to your certificate, and a badge appears next to your name.</p><button type="button" onClick={onRequestVerification} className="btn btn-secondary mt-3">Ask for the badge</button></>}
            </div>
          )}
          <div>
            <p className="text-base font-bold text-slate-900">Only you see this</p>
            <p className="text-base text-slate-600 mt-1 break-words">{[profile.email, profile.studentId && `student ID ${profile.studentId}`].filter(Boolean).join(', ')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <button type="button" onClick={onLogout} className="btn btn-secondary"><LogOut className="w-4 h-4" /> Log out</button>
            <button type="button" onClick={() => onNavigate('alumniProfile', { id: profile.uid || profile.id, name: profile.name })} className="link-more">See your profile as others do</button>
          </div>
        </div>
      </details>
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
        <Section title={`Other batches in your ${unitOf(others[0].university)}`}>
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
