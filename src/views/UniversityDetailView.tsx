import React, { useMemo, useRef, useState } from 'react';
import { capital, degreeOf, hasFaculties, unitOf, unitsOf } from '../data/faculties';
import { ArrowLeft, ExternalLink, Heart, Search } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { HeadlineRow, useHeadlines } from '../components/Headlines';
import { NotableList, NotableStrip, useNotableAlumni } from '../components/NotableAlumni';
import { KnowThisPlace } from '../components/member/CampusFacts';
import { AutoMore } from '../components/AutoMore';
import { CountUp } from '../motion/CountUp';
import { MemberBadge } from '../components/MemberBadge';
import { UniversityLogo } from '../components/UniversityLogo';
import { getUniversityInfo } from '../data/universityInfo';
import { uniquePeople } from '../utils/uniquePeople';
import { University } from '../types';

interface UniversityDetailViewProps {
  universityName: string;
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
}

const GROUP_LABELS: Record<string, string> = {
  Arts: 'Arts, social sciences and fine arts',
  Business: 'Business',
  Engineering: 'Engineering and technology',
  Science: 'Science',
  Health: 'Health and medicine',
  Agriculture: 'Agriculture',
  Law: 'Law',
};

const key = (value?: string) => (value || '').trim().toLowerCase();
const departmentKey = (value?: string) => key(value).replace(/&/g, 'and').replace(/\s+/g, ' ');

export const UniversityDetailView: React.FC<UniversityDetailViewProps> = ({ universityName, onNavigate, onBack }) => {
  const { universities, departments, alumni, batches, submitChangeRequest, toggleFollowUniversity, isFollowingUniversity } = useData();
  const { currentUser, userProfile, isSuperAdmin } = useAuth();

  const [tab, setTab] = useState<'departments' | 'notable' | 'graduates' | 'news'>('departments');
  const sectionsRef = useRef<HTMLDivElement | null>(null);
  const [filter, setFilter] = useState('');
  const [showEditModal, setShowEditModal] = useState(false);
  const [editOverview, setEditOverview] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [notice, setNotice] = useState('');
  const [visiblePeople, setVisiblePeople] = useState(24);

  const university: University = useMemo(
    () =>
      universities.find((u) => key(u.name) === key(universityName) || u.id === universityName) || {
        id: 'uni-' + encodeURIComponent(key(universityName).replace(/[^a-z0-9]/g, '-')),
        name: universityName,
        type: 'Public',
        location: '',
        alumniCount: 0,
        departmentCount: 0,
        employmentRate: 0,
      },
    [universities, universityName]
  );
  const info = getUniversityInfo(university.name);
  const { people: notable, loading: notableLoading } = useNotableAlumni(university.name);
  const { items: headlines, loading: newsLoading } = useHeadlines(university.name);

  const graduates = useMemo(
    () => uniquePeople(alumni).filter((a) => key(a.university) === key(university.name) && a.status === 'APPROVED'),
    [alumni, university.name]
  );

  const departmentGroups = useMemo(() => {
    const unique = new Map<string, { name: string; group: string }>();
    departments
      .filter((d) => key(d.university) === key(university.name) && d.status !== 'Inactive')
      .forEach((d) => !unique.has(departmentKey(d.name)) && unique.set(departmentKey(d.name), { name: d.name, group: d.group || 'Other' }));
    graduates.forEach((a) => {
      if (a.department && !unique.has(departmentKey(a.department))) unique.set(departmentKey(a.department), { name: a.department, group: 'Other' });
    });
    // Six faculties need no headings to find one's way.
    if (hasFaculties(university.name)) return unique.size ? [{ group: '', names: [...unique.values()].map(({ name }) => name) }] : [];
    const groups = new Map<string, string[]>();
    unique.forEach(({ name, group }) => groups.set(group, [...(groups.get(group) || []), name]));
    return Array.from(groups.entries())
      .map(([group, names]) => ({ group, names: names.sort((a, b) => a.localeCompare(b)) }))
      .sort((a, b) => b.names.length - a.names.length);
  }, [departments, graduates, university.name]);

  const departmentTotal = departmentGroups.reduce((sum, g) => sum + g.names.length, 0);
  const batchTotal = batches.filter((b) => key(b.university) === key(university.name)).length;
  const graduatesIn = (department: string) => graduates.filter((a) => departmentKey(a.department) === departmentKey(department)).length;
  const shownGroups = departmentGroups
    .map((g) => ({ ...g, names: g.names.filter((n) => key(n).includes(key(filter))) }))
    .filter((g) => g.names.length > 0);
  const shownPeople = graduates.filter((a) => key([a.name, a.jobRole, a.company, a.department, a.graduationYear].join(' ')).includes(key(filter)));

  const following = isFollowingUniversity(university.name);
  const place = info?.location || university.location;
  const website = university.website || info?.website;
  const facts: Array<[string, React.ReactNode]> = [
    ['Founded', info?.established],
    ['Type', university.type],
    ['Location', place],
    [capital(unitsOf(university.name)), departmentTotal ? <CountUp value={departmentTotal} /> : ''],
    ['Graduates here', graduates.length ? <CountUp value={graduates.length} /> : ''],
    ['Batches', batchTotal ? <CountUp value={batchTotal} /> : ''],
  ];

  const isThisUniAdmin = isSuperAdmin;

  const handleProposeChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    await submitChangeRequest({
      requesterId: currentUser.uid,
      requesterName: userProfile?.name || 'University Admin',
      requesterEmail: currentUser.email || '',
      requesterRole: userProfile?.role || 'UNIVERSITY_ADMIN',
      targetType: 'UNIVERSITY',
      targetId: university.id,
      targetTitle: university.name,
      university: university.name,
      oldValue: JSON.stringify({ overview: university.overview, location: university.location }),
      newValue: JSON.stringify({ overview: editOverview || university.overview, location: editLocation || university.location }),
      reason: 'Updated institutional profile details for public network.',
    });

    setShowEditModal(false);
    setNotice('Sent. The change appears once a Super Admin approves it.');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="phone-band phone-band-center [--page-top:2rem]">
      <button type="button" onClick={() => (onBack ? onBack() : onNavigate('universities'))} className="back-link">
        <ArrowLeft className="w-4 h-4" /> Universities
      </button>

      <header className="mt-6 flex flex-col sm:flex-row gap-6 sm:gap-8 items-start">
        <span className="travelling-logo"><UniversityLogo name={university.name} logoUrl={university.logoUrl} size="xl" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="page-title">
            {university.name}
            {(university.shortName || info?.short) && <span className="text-slate-400 font-bold"> {university.shortName || info?.short}</span>}
          </h1>
          {(university.overview || info?.summary) && (
            <p className="mt-4 text-lg text-slate-600 leading-relaxed max-w-3xl">{university.overview || info?.summary}</p>
          )}
          <div className="mt-6 flex flex-wrap gap-2.5">
            <button
              type="button"
              aria-pressed={following}
              onClick={() => (currentUser ? toggleFollowUniversity(university.name) : onNavigate('account', { mode: 'login' }))}
              className={`btn ${following ? 'btn-secondary' : 'btn-primary'}`}
            >
              <Heart className={`w-4 h-4 ${following ? 'fill-current text-rose-600' : ''}`} /> {following ? 'Following' : 'Follow'}
            </button>
            {website && (
              <a href={website} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                Official website <ExternalLink className="w-4 h-4" />
              </a>
            )}
            {info?.wikipedia && (
              <a href={info.wikipedia} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                Wikipedia <ExternalLink className="w-4 h-4" />
              </a>
            )}
            {isThisUniAdmin && (
              <button
                type="button"
                onClick={() => {
                  setEditOverview(university.overview || info?.summary || '');
                  setEditLocation(place || '');
                  setShowEditModal(true);
                }}
                className="btn btn-secondary"
              >
                Suggest an edit
              </button>
            )}
          </div>
        </div>
      </header>
      </div>

      {notice && <p role="status" className="mt-6 rounded-2xl bg-blue-50 text-blue-800 font-semibold px-5 py-4">{notice}</p>}

      <dl className="mt-6 sm:mt-10 sm:border-y border-slate-200 sm:py-6 grid grid-cols-3 phone-facts lg:flex lg:justify-between gap-2 sm:gap-x-6 sm:gap-y-5">
        {facts.filter(([, value]) => value).map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-slate-500">{label}</dt>
            <dd className="text-lg font-bold navy mt-0.5">{value}</dd>
          </div>
        ))}
      </dl>

      <KnowThisPlace university={university.name} onNavigate={onNavigate} className="mt-8 sm:mt-10" />

      <NotableStrip
        people={notable}
        onSeeAll={() => {
          setTab('notable');
          sectionsRef.current?.scrollIntoView({ behavior: 'smooth' });
        }}
      />

      <div ref={sectionsRef} className="mt-10 scroll-mt-24 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="segmented" role="group" aria-label="Sections">
          <button type="button" aria-pressed={tab === 'departments'} onClick={() => setTab('departments')}>{capital(unitsOf(university.name))}</button>
          <button type="button" aria-pressed={tab === 'graduates'} onClick={() => setTab('graduates')}>Graduates</button>
          <button type="button" aria-pressed={tab === 'notable'} onClick={() => setTab('notable')}>Well-known</button>
          <button type="button" aria-pressed={tab === 'news'} onClick={() => setTab('news')}>News</button>
        </div>
        {(tab === 'departments' || tab === 'graduates') && (tab === 'departments' ? departmentTotal > 8 : graduates.length > 8) && (
          <label className="relative sm:w-72">
            <span className="sr-only">Filter</span>
            <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={tab === 'departments' ? `Find a ${unitOf(university.name)}` : 'Name, company or year'} className="account-input account-input-icon" />
          </label>
        )}
      </div>

      {tab === 'departments' && (
        <div className="mt-8 space-y-10">
          {shownGroups.map(({ group, names }) => (
            <section key={group}>
              {group && <h2 className="text-lg font-bold navy">{GROUP_LABELS[group] || `Other ${unitsOf(university.name)}`}</h2>}
              <ul className="mt-3 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 border-t border-slate-200">
                {names.map((name) => {
                  const count = graduatesIn(name);
                  return (
                    <li key={name} className="border-b border-slate-200">
                      <button
                        type="button"
                        onClick={() => onNavigate('departmentProfile', { dept: name, uni: university.name })}
                        className="w-full py-3.5 flex items-baseline justify-between gap-3 text-left text-base font-medium text-slate-800 hover:text-blue-700 cursor-pointer"
                      >
                        <span>{name}{degreeOf(university.name, name) && <span className="block text-sm font-normal text-slate-500">{degreeOf(university.name, name)}</span>}</span>
                        {count > 0 && <span className="text-sm text-slate-500 shrink-0">{count}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {departmentTotal === 0 && (
            <p className="text-base text-slate-600 max-w-xl">We do not have a checked list of {unitsOf(university.name)} for this university yet. Graduates can still join and type theirs.</p>
          )}
          {departmentTotal > 0 && shownGroups.length === 0 && <p className="text-base text-slate-600">No {unitOf(university.name)} matches “{filter}”.</p>}
        </div>
      )}

      {tab === 'graduates' && (
        <div className="mt-8">
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {shownPeople.slice(0, visiblePeople).map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => onNavigate('alumniProfile', { id: a.id, name: a.name })} className="card w-full h-full p-5 text-left hover:border-blue-400 transition-colors cursor-pointer">
                  <span className="block text-base font-bold text-slate-900">{a.name}</span>
                  <span className="block text-sm text-slate-600 mt-1">{[a.jobRole, a.company].filter(Boolean).join(', ')}</span>
                  <span className="block text-sm text-slate-500 mt-2">{[a.department, a.graduationYear].filter(Boolean).join(', ')}</span>
                  <span className="block mt-3"><MemberBadge type="Alumni" verified={a.isVerified} /></span>
                </button>
              </li>
            ))}
          </ul>
          <AutoMore shown={Math.min(visiblePeople, shownPeople.length)} total={shownPeople.length} onMore={() => setVisiblePeople((v) => v + 24)} />
          {shownPeople.length === 0 && (
            <div className="rounded-3xl bg-blue-50 p-8 text-center">
              <p className="text-lg font-bold navy">{filter ? `Nobody matches “${filter}”.` : `No graduates of ${university.name} have joined yet.`}</p>
              {!filter && !currentUser && (
                <button type="button" onClick={() => onNavigate('account', { mode: 'signup', type: 'Alumni', uni: university.name })} className="btn btn-primary mt-5">Be the first</button>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'notable' && <NotableList key={university.name} people={notable} loading={notableLoading} university={university.name} onNavigate={onNavigate} />}

      {tab === 'news' && (
        <div className="mt-6 max-w-3xl divide-y divide-slate-200">
          {newsLoading && <div className="h-16 rounded-2xl bg-slate-100 animate-pulse" />}
          {headlines.map((item) => <HeadlineRow key={item.url} item={item} />)}
          {!newsLoading && headlines.length === 0 && <p className="py-4 text-base text-slate-600">No recent headlines about {university.name}.</p>}
        </div>
      )}

      {/* Edit Proposal Modal for University Admin */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card max-w-lg w-full p-6 shadow-2xl">
            <h3 className="text-xl font-black navy">Propose University Information Change</h3>
            <p className="text-xs text-slate-500 mt-1">
              Submissions go to the central approval queue. Only Super Admin approved changes become public.
            </p>

            <form onSubmit={handleProposeChanges} className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-600">Location</label>
                <input
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  className="account-input mt-1"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600">Overview / Vision</label>
                <textarea
                  value={editOverview}
                  onChange={(e) => setEditOverview(e.target.value)}
                  rows={4}
                  className="account-input mt-1"
                  required
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-soft">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                >
                  Submit Change Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
