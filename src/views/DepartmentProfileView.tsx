import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  universityInitials,
  getUniversityLogo,
  normalizeDepartmentName,
  DU_CSE_ANALYTICS,
  DU_EEE_ANALYTICS,
  DU_EEE_ERAS,
  DU_EEE_RESEARCH_LABS,
} from '../data/initialData';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  Bot,
  Flame,
  Award,
  Shield,
  Clock,
  ExternalLink,
  Sparkles,
  Plus,
  Pin,
  CheckCircle2,
  RefreshCw,
  Newspaper,
  ArrowLeft,
  Briefcase,
  Globe,
  Building2,
  GraduationCap,
  BarChart3,
  Info,
  Calendar,
  History,
  TrendingUp,
  Cpu,
  Microscope,
  Radio,
  Atom,
} from 'lucide-react';
import { Role, Batch } from '../types';

import { HeadlineRow, useHeadlines } from '../components/Headlines';
import { mentionsDepartment } from '../utils/newsRanking';
import { KnowThisPlace } from '../components/member/CampusFacts';
import { findDepartment } from '../member/facts';
import { Bars, countOf, fieldOf } from '../components/Bars';
import { StatTile } from '../components/StatTile';
import { UniversityLogo } from '../components/UniversityLogo';

interface DepartmentProfileViewProps {
  departmentName: string;
  universityName: string;
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
}

export const DepartmentProfileView: React.FC<DepartmentProfileViewProps> = ({
  departmentName,
  universityName,
  onNavigate,
  onBack,
}) => {
  const { currentUser, userProfile, isSuperAdmin } = useAuth();
  const {
    alumni: alumniRecords,
    students: studentRecords,
    batches: batchRecords,
    departments: departmentRecords,
    submitChangeRequest,
    createNewsArticle,
  } = useData();


  const [showEditModal, setShowEditModal] = useState(false);
  const [editAchievements, setEditAchievements] = useState('');

  // AI News Bot states
  const [showAddNewsModal, setShowAddNewsModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSummary, setNewSummary] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<any>('Alumni special achievements');
  const [newPrizeName, setNewPrizeName] = useState('');
  const [newIsHot, setNewIsHot] = useState(false);

  // Administrative controls belong strictly in the Admin Dashboard
  const canMakePermanent = false;

  const { items: headlines, loading: newsLoading } = useHeadlines(universityName);
  // News that names this department first, then the rest of its university.
  const departmentNews = [...headlines]
    .sort((a, b) => Number(mentionsDepartment(b.title, departmentName)) - Number(mentionsDepartment(a.title, departmentName)))
    .slice(0, 5);

  const handleCreateDeptNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    await createNewsArticle({
      title: newTitle.trim(),
      summary: newSummary.trim(),
      content: newContent.trim(),
      category: newCategory,
      university: universityName,
      department: departmentName,
      alumniPrizeName: newPrizeName.trim() || undefined,
      isHotTopic: newIsHot,
      hotTopicReason: newIsHot ? 'Flagged as high-impact departmental milestone' : undefined,
      imageUrl: '',
      authorId: currentUser.uid,
      authorName: userProfile?.name || 'Department Administrator',
      status: 'PUBLISHED',
      views: 1,
      isPermanent: canMakePermanent,
      expiresAt: canMakePermanent
        ? undefined
        : new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
    });
    setShowAddNewsModal(false);
    setNewTitle('');
    setNewSummary('');
    setNewContent('');
    setNewPrizeName('');
    setNewIsHot(false);
  };

  const uLower = (universityName || '').toLowerCase().trim();
  const dLower = (departmentName || '').toLowerCase().trim();

  const normD = (departmentName || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

  const [selectedEeeEra, setSelectedEeeEra] = useState<string>('ALL');

  const isDuCse =
    uLower === 'university of dhaka' &&
    (normD.includes('computerscience') || normD.includes('cse'));

  const isDuEee =
    uLower === 'university of dhaka' &&
    (normD.includes('electrical') ||
      normD.includes('eee') ||
      normD.includes('appliedphysics') ||
      normD.includes('ape') ||
      normD.includes('apece'));

  // All department metrics are derived from approved live records with fuzzy & normalized linkage.
  const departmentAlumni = alumniRecords.filter((a) => {
    if (a.status !== 'APPROVED') return false;
    const uniMatch = (a.university || '').toLowerCase().trim() === uLower;
    const aDeptLower = (a.department || '').toLowerCase().trim();
    const aDeptNorm = (a.department || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
    let deptMatch = aDeptLower === dLower || aDeptNorm === normD;
    if (isDuEee) {
      deptMatch =
        deptMatch ||
        aDeptNorm.includes('electrical') ||
        aDeptNorm.includes('eee') ||
        aDeptNorm.includes('appliedphysics') ||
        aDeptNorm.includes('apece') ||
        aDeptNorm.includes('ape');
    }
    return uniMatch && deptMatch;
  });
  const departmentStudents = studentRecords.filter((s) => {
    if (s.status !== 'APPROVED') return false;
    const uniMatch = (s.university || '').toLowerCase().trim() === uLower;
    const sDeptLower = (s.department || '').toLowerCase().trim();
    const sDeptNorm = (s.department || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
    let deptMatch = sDeptLower === dLower || sDeptNorm === normD;
    if (isDuEee) {
      deptMatch =
        deptMatch ||
        sDeptNorm.includes('electrical') ||
        sDeptNorm.includes('eee') ||
        sDeptNorm.includes('appliedphysics') ||
        sDeptNorm.includes('apece') ||
        sDeptNorm.includes('ape');
    }
    return uniMatch && deptMatch;
  });

  const alumni = departmentAlumni.length;
  const companies = new Set(departmentAlumni.map((a) => a.company).filter(Boolean)).size;
  const countries = new Set(departmentAlumni.map((a) => a.country).filter(Boolean)).size;

  // Real employment calculation: verified employed in industry, tech, public sector, academia
  const verifiedEmployedAlumni = useMemo(() => {
    return departmentAlumni.filter((a) => {
      const s = (a.careerStatus || '').toLowerCase();
      return (
        s.includes('employ') ||
        Boolean(a.company && a.company !== 'Unrecorded' && a.company !== 'Unknown') ||
        Boolean(a.jobRole)
      );
    });
  }, [departmentAlumni]);

  const higherStudyAlumni = useMemo(() => {
    return departmentAlumni.filter((a) => {
      const s = (a.careerStatus || '').toLowerCase();
      const r = (a.jobRole || '').toLowerCase();
      return (
        s.includes('further') ||
        s.includes('phd') ||
        s.includes('study') ||
        s.includes('academic') ||
        s.includes('research') ||
        r.includes('ph.d') ||
        r.includes('researcher') ||
        r.includes('professor')
      );
    });
  }, [departmentAlumni]);

  const verifiedEmploymentCount = verifiedEmployedAlumni.length;
  const higherStudyCount = higherStudyAlumni.length;
  const verifiedStatusCount = departmentAlumni.filter((a) => Boolean(a.careerStatus || a.jobRole || a.company)).length;
  const unverifiedStatusCount = Math.max(0, departmentAlumni.length - verifiedStatusCount);

  const employment = departmentAlumni.length > 0
    ? Math.round((verifiedEmploymentCount / departmentAlumni.length) * 100)
    : 0;
  const higherStudy = departmentAlumni.length > 0
    ? Math.round((higherStudyCount / departmentAlumni.length) * 100)
    : 0;

  // Chronologically sorted graduation batches from earliest to latest
  const deptBatches = useMemo(() => {
    let fromRecords = batchRecords.filter((b) => {
      const uMatch = (b.university || '').toLowerCase().trim() === uLower;
      const bNorm = normalizeDepartmentName(b.department || '');
      let dMatch =
        (b.department || '').toLowerCase().trim() === dLower ||
        bNorm === normD;
      if (isDuEee) {
        dMatch =
          dMatch ||
          bNorm.includes('electrical') ||
          bNorm.includes('eee') ||
          bNorm.includes('appliedphysics') ||
          bNorm.includes('apece') ||
          bNorm.includes('ape');
      }
      return uMatch && dMatch;
    });

    if (isDuEee && selectedEeeEra !== 'ALL') {
      fromRecords = fromRecords.filter((b) => {
        const era = (b as any).era;
        if (selectedEeeEra === 'applied-physics') return era?.includes('Applied Physics');
        if (selectedEeeEra === 'ape') return era?.includes('APE (');
        if (selectedEeeEra === 'apece') return era?.includes('APECE');
        if (selectedEeeEra === 'eee') return era?.includes('EEE');
        return true;
      });
    }

    if (fromRecords.length > 0) {
      return [...fromRecords].sort((a, b) => {
        const numA = a.batchNumber !== undefined ? a.batchNumber : parseInt(a.year || '0', 10);
        const numB = b.batchNumber !== undefined ? b.batchNumber : parseInt(b.year || '0', 10);
        return numA - numB;
      });
    }

    // Dynamic fallback from alumni & students
    const yearSet = new Set<string>();
    departmentAlumni.forEach((a) => {
      if (a.graduationYear) yearSet.add(a.graduationYear);
      if (a.batch) {
        const m = a.batch.match(/\b(19\d\d|20\d\d)\b/);
        if (m) yearSet.add(m[1]);
      }
    });
    if (yearSet.size === 0) {
      ['2020', '2021', '2022', '2023', '2024', '2025'].forEach((y) => yearSet.add(y));
    }

    return Array.from(yearSet)
      .sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
      .map((yr, idx): Batch => ({
        id: `batch-${yr}`,
        year: yr,
        department: departmentName,
        university: universityName,
        batchNumber: idx + 1,
        batchName: `${yr} Batch`,
        sessionName: undefined,
        degree: undefined,
        studentsCount: 0,
        employedRate: 0,
        higherStudyRate: 0,
        internationalRate: 0,
        entrepreneursRate: 0,
      }));
  }, [batchRecords, departmentAlumni, uLower, dLower, normD, departmentName, universityName]);

  // Institutional authorization: Super Admins or assigned Department Admins can propose changes
  const isThisDeptAdmin = Boolean(
    isSuperAdmin ||
    (userProfile?.role === 'DEPARTMENT_ADMIN' &&
      (userProfile.assignedUniversity || userProfile.university)?.toLowerCase().trim() === uLower &&
      (userProfile.assignedDepartment || userProfile.department)?.toLowerCase().trim() === dLower)
  );

  const handleProposeDeptChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;

    await submitChangeRequest({
      requesterId: currentUser.uid,
      requesterName: userProfile?.name || 'Department Admin',
      requesterEmail: currentUser.email || '',
      requesterRole: userProfile?.role || 'DEPARTMENT_ADMIN',
      targetType: 'DEPARTMENT',
      targetId: 'dept-' + encodeURIComponent(departmentName.toLowerCase().replace(/[^a-z0-9]/g, '-')),
      targetTitle: `${departmentName} (${universityName})`,
      university: universityName,
      department: departmentName,
      oldValue: JSON.stringify({ achievements: 'Academic and graduate benchmark' }),
      newValue: JSON.stringify({ achievements: editAchievements }),
      reason: 'Updated department achievements and research outcomes.',
    });

    setShowEditModal(false);
    alert('Change request submitted for Super Admin review!');
  };

  const record = findDepartment(departmentRecords, universityName, departmentName);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="phone-band phone-band-center">
      <button
        type="button"
        onClick={() => (onBack ? onBack() : onNavigate('universityDetail', { name: universityName }))}
        className="back-link"
      >
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <header className="mt-6 flex flex-col sm:flex-row gap-6 sm:gap-8 items-start">
        <UniversityLogo name={universityName} size="xl" />
        <div className="min-w-0 flex-1">
          <h1 className="page-title">{departmentName}</h1>
          <button type="button" onClick={() => onNavigate('universityDetail', { name: universityName })} className="mt-3 text-lg text-slate-600 hover:text-blue-700 hover:underline underline-offset-4 text-left cursor-pointer">
            {universityName}
          </button>
          <div className="mt-6 flex flex-wrap gap-2.5">
            {!currentUser && (
              <button type="button" onClick={() => onNavigate('account', { mode: 'signup', type: 'Alumni', uni: universityName, dept: departmentName })} className="btn btn-primary">
                I studied here
              </button>
            )}
            {isThisDeptAdmin && (
              <button type="button" onClick={() => setShowEditModal(true)} className="btn btn-secondary">Suggest an edit</button>
            )}
            {isThisDeptAdmin && (
              <button type="button" onClick={() => setShowAddNewsModal(true)} className="btn btn-secondary">Post news</button>
            )}
          </div>
        </div>
      </header>
      </div>

      {record && (record.description || record.established || record.website) && (
        <div className="mt-8 max-w-3xl">
          {record.description && <p className="text-lg text-slate-700 leading-relaxed">{record.description}</p>}
          <p className="mt-2 text-base text-slate-500 flex flex-wrap gap-x-5 gap-y-1">
            {record.established && <span>Started in {record.established}</span>}
            {record.website && <a href={record.website} target="_blank" rel="noopener noreferrer" className="link-more">Department website</a>}
            {record.addedBy && <span>Written down by {record.addedBy}</span>}
          </p>
        </div>
      )}

      <KnowThisPlace university={universityName} department={departmentName} onNavigate={onNavigate} className="mt-8" />

      {/* Metrics */}
      {alumni > 0 && (
        <>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-6">
        <StatTile value={alumni} label="graduates here" />
        <StatTile value={employment} suffix="%" label="list a job" />
        <StatTile value={higherStudy} suffix="%" label="studied further" />
        <StatTile value={countries} label={countries === 1 ? 'country' : 'countries'} />
        <StatTile value={companies} label="workplaces" />
      </div>

      <div className="mt-6 grid lg:grid-cols-3 gap-4">
        <Bars title="What they do" rows={countOf(departmentAlumni.map((a) => fieldOf(a.sector)))} />
        <Bars title="Where they work" rows={countOf(departmentAlumni.map((a) => a.company))} />
        <Bars title="Where they live" rows={countOf(departmentAlumni.map((a) => a.country))} />
      </div>
        </>
      )}

      {/* Batches Explorer in Chronological Order */}
      <div className="card p-6 mt-6 bg-white border border-slate-200/90 shadow-xs rounded-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1.5 bg-blue-100 text-blue-700 rounded-lg">
                <Calendar className="w-4 h-4" />
              </span>
              <h2 className="text-xl font-black navy">
                Batches ({deptBatches.length})
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              From the first batch to the latest
            </p>
          </div>
          <span className="pill text-blue-600 bg-blue-50 border-blue-200 text-xs font-bold">
            Earliest → Latest
          </span>
        </div>

        {isDuEee && (
          <div className="mt-4 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Atom className="w-3.5 h-3.5 text-blue-600" />
                <span>60-Year Department Nomenclature & Era Continuum (1965–2026)</span>
              </span>
              <span className="text-[11px] text-slate-400">
                Founded Sept 1965 at Curzon Hall
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedEeeEra('ALL')}
                className={`text-xs px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                  selectedEeeEra === 'ALL'
                    ? 'bg-navy text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All Eras ({deptBatches.length} Batches)
              </button>
              {DU_EEE_ERAS.map((era) => (
                <button
                  key={era.id}
                  type="button"
                  onClick={() => setSelectedEeeEra(era.id)}
                  className={`text-xs px-3 py-1.5 rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    selectedEeeEra === era.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200/80'
                  }`}
                >
                  <span>{era.shortName}</span>
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    selectedEeeEra === era.id ? 'bg-white/20 text-white' : 'bg-blue-100 text-blue-800'
                  }`}>
                    {era.years}
                  </span>
                </button>
              ))}
            </div>

            {selectedEeeEra !== 'ALL' && (() => {
              const activeEra = DU_EEE_ERAS.find((e) => e.id === selectedEeeEra);
              if (!activeEra) return null;
              return (
                <div className="mt-3 p-3.5 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-slate-50 border border-blue-200/70 rounded-xl text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 pb-2 border-b border-blue-100">
                    <b className="navy text-sm font-black">{activeEra.name}</b>
                    <span className="text-blue-700 font-bold text-[11px] bg-blue-100/70 px-2 py-0.5 rounded-md">
                      {activeEra.batches} · {activeEra.degree}
                    </span>
                  </div>
                  <p className="text-slate-600 mt-2 leading-relaxed">
                    {activeEra.description}
                  </p>
                  <div className="mt-2.5 pt-2 border-t border-blue-100/60 flex items-center gap-1.5 flex-wrap text-[11px]">
                    <span className="font-bold text-slate-500">Batches to look at:</span>
                    {activeEra.keyAlumni.map((k) => (
                      <span key={k} className="px-2 py-0.5 bg-white border border-slate-200 rounded-lg text-slate-700 font-medium shadow-2xs">
                        {k}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 mt-5">
          {deptBatches.map((b) => {
            const count = departmentAlumni.filter((a) => {
              if (b.batchNumber !== undefined && a.batchNumber === b.batchNumber) return true;
              return a.graduationYear === b.year || a.batch?.includes(b.year);
            }).length;

            return (
              <button
                key={b.id || b.year}
                onClick={() =>
                  onNavigate('departmentBatch', {
                    dept: departmentName,
                    uni: universityName,
                    batch: b.year,
                    batchNumber: String(b.batchNumber ?? ''),
                  })
                }
                className="p-4 border border-slate-200 rounded-xl hover:border-blue-400 hover:shadow-md text-left transition group bg-white cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-blue-600 uppercase tracking-wider">
                      {b.batchNumber !== undefined && b.batchNumber > 0 ? `Batch #${b.batchNumber}` : 'First batch'}
                    </span>
                    <span className="text-xs text-slate-400 group-hover:text-blue-600 transition">→</span>
                  </div>
                  <b className="block navy group-hover:text-blue-600 transition text-sm mt-1">
                    {b.batchName || `${b.year} Batch`}
                  </b>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {b.sessionName ? `Session ${b.sessionName}` : `Graduated ${b.year}`}
                    {b.degree ? ` · ${b.degree}` : ''}
                  </p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600">
                    {count} alumni {count > 0 ? 'profiles' : ''}
                  </span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    count > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                  }`}>
                    {count > 0 ? `${count} here` : 'Be the first'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Historical Milestones (DU CSE Heritage) */}
      {isDuCse && DU_CSE_ANALYTICS.historyMilestones && (
        <div className="card p-6 mt-6 bg-white border border-slate-200/90 shadow-xs rounded-2xl">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <span className="p-1.5 bg-amber-100 text-amber-700 rounded-lg">
              <History className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-xl font-black navy">
                Department History & Milestones
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Official institutional milestones from 1992 foundation to modern global presence
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
            {DU_CSE_ANALYTICS.historyMilestones.map((m, idx) => (
              <div key={idx} className="p-3.5 bg-slate-50 rounded-xl border border-slate-100">
                <div className="text-xs font-black text-blue-600 uppercase tracking-widest">
                  {m.year}
                </div>
                <b className="navy text-sm block mt-1">{m.title}</b>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  {m.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Historical Milestones & Research Ecosystem (DU EEE Heritage) */}
      {isDuEee && (
        <div className="space-y-6 mt-6">
          {/* 1. Official APECE-EEE Registry & Verification Audit Card */}
          <div className="card p-6 bg-gradient-to-br from-slate-900 via-navy to-slate-900 text-white rounded-2xl shadow-md border border-slate-700/60">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-700/60">
              <div>
                <div className="flex items-center gap-2">
                  <span className="p-1.5 bg-blue-500/20 text-blue-300 border border-blue-400/30 rounded-lg">
                    <Shield className="w-4 h-4 text-blue-400" />
                  </span>
                  <span className="text-xs font-bold text-blue-300 tracking-wider uppercase">
                    Official Alumni Registry & Verification Audit
                  </span>
                </div>
                <h3 className="text-xl font-black text-white mt-1">
                  60-Year Department Census & Dual-Verification Standard
                </h3>
                <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                  Audited across 628 registered entries on the official DU APECE-EEE Alumni Association registry (<code className="text-blue-300">apece-eee-alumni.org</code>) and official University of Dhaka faculty & laboratory registries (<code className="text-blue-300">du.ac.bd/body/EEE</code>).
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href="https://apece-eee-alumni.org"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Alumni Portal</span>
                </a>
                <a
                  href="https://www.du.ac.bd/body/EEE"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>DU Department Portal</span>
                </a>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 mt-4">
              <div className="p-3 bg-white/5 border border-white/10 rounded-xl">
                <span className="text-[11px] text-slate-400 block font-medium">Audited Portal Registry</span>
                <b className="text-lg text-white font-black block mt-0.5">{DU_EEE_ANALYTICS.totalOfficialPortalRegistryAudited} Entries</b>
                <span className="text-[10px] text-slate-400">Batches 2–53 audited</span>
              </div>
              <div className="p-3 bg-white/5 border border-white/10 rounded-xl">
                <span className="text-[11px] text-slate-400 block font-medium">Documented Research Cohort</span>
                <b className="text-lg text-emerald-400 font-black block mt-0.5">{DU_EEE_ANALYTICS.totalResearchedAlumniInDirectory} Alumni Profiles</b>
                <span className="text-[10px] text-emerald-300/80">Batches 3 through 2025</span>
              </div>
              <div className="p-3 bg-white/5 border border-white/10 rounded-xl">
                <span className="text-[11px] text-slate-400 block font-medium">Evidence Verification Rate</span>
                <b className="text-lg text-blue-300 font-black block mt-0.5">97.0% Verified</b>
                <span className="text-[10px] text-blue-200/80">96 confirmed · 1 partial · 2 review</span>
              </div>
              <div className="p-3 bg-white/5 border border-white/10 rounded-xl">
                <span className="text-[11px] text-slate-400 block font-medium">Disambiguated Clusters</span>
                <b className="text-lg text-amber-300 font-black block mt-0.5">3 Homonym Groups</b>
                <span className="text-[10px] text-amber-200/80">Abul Kalam Azad, Mahmudul, Mainul</span>
              </div>
            </div>
          </div>

          {/* 2. Curzon Hall Research Labs & Innovation Ecosystem */}
          <div className="card p-6 bg-white border border-slate-200/90 shadow-xs rounded-2xl">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <span className="p-1.5 bg-blue-100 text-blue-700 rounded-lg">
                <Cpu className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-xl font-black navy">
                  Curzon Hall Research Ecosystem & Specialized Labs
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Advanced micro-nano, semiconductor, photonics, radar sensing, and digital fabrication facilities
                </p>
              </div>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 mt-5">
              {DU_EEE_RESEARCH_LABS.map((lab) => (
                <div key={lab.id} className="p-4 bg-slate-50/80 rounded-xl border border-slate-200/80 flex flex-col justify-between">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 inline-block mb-1.5">
                      {lab.lead}
                    </span>
                    <b className="navy text-sm block leading-snug">{lab.name}</b>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                      {lab.focus}
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-200/60 text-[11px] text-slate-500">
                    <span className="font-bold text-slate-700">Publications: </span>
                    <span>{lab.notableOutputs}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3. 60-Year Historical Milestones (1965–2026) */}
          <div className="card p-6 bg-white border border-slate-200/90 shadow-xs rounded-2xl">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
              <span className="p-1.5 bg-amber-100 text-amber-700 rounded-lg">
                <History className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-xl font-black navy">
                  Department History & 60-Year Milestones (1965–2026)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Institutional continuity from Applied Physics founding to Curzon Hall modern engineering leadership
                </p>
              </div>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
              {DU_EEE_ANALYTICS.historyMilestones.map((m, idx) => (
                <div key={idx} className="p-3.5 bg-slate-50 rounded-xl border border-slate-100">
                  <div className="text-xs font-black text-blue-600 uppercase tracking-widest">
                    {m.year}
                  </div>
                  <b className="navy text-sm block mt-1">{m.title}</b>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {m.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <section className="mt-14 max-w-3xl">
        <h2 className="section-title">In the news</h2>
        <div className="mt-2 divide-y divide-slate-200">
          {departmentNews.map((item) => <HeadlineRow key={item.url} item={item} />)}
          {!newsLoading && headlines.length === 0 && <p className="py-4 text-base text-slate-600">No recent headlines about {universityName}.</p>}
        </div>
      </section>

      {/* Post News Modal */}
      {showAddNewsModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card max-w-xl w-full p-6 shadow-2xl border-soft">
            <h3 className="text-xl font-black navy">Post Department News & Accolade</h3>
            <p className="text-xs text-slate-500 mt-1">
              Publish news, prizes, or research achievements for {departmentName} ({universityName}).
            </p>

            <form onSubmit={handleCreateDeptNews} className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Headline / Title *</label>
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="account-input"
                  placeholder="e.g. Department Alumni Awarded National AI Fellowship..."
                  required
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Category *</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as any)}
                    className="account-input bg-white cursor-pointer"
                  >
                    <option value="Alumni special achievements">Alumni special achievements</option>
                    <option value="Alumni achievements">Alumni achievements</option>
                    <option value="Department announcements">Department announcements</option>
                    <option value="Research">Research</option>
                    <option value="Scholarships">Scholarships</option>
                    <option value="Events">Events</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">
                    Special Prize / Award Name
                  </label>
                  <input
                    value={newPrizeName}
                    onChange={(e) => setNewPrizeName(e.target.value)}
                    className="account-input"
                    placeholder="e.g. IEEE Fellow 2026, Gold Medal"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 p-3 bg-rose-50 rounded-xl border border-rose-200">
                <input
                  type="checkbox"
                  id="markHot"
                  checked={newIsHot}
                  onChange={(e) => setNewIsHot(e.target.checked)}
                  className="rounded text-rose-600 focus:ring-rose-500 cursor-pointer"
                />
                <label htmlFor="markHot" className="text-xs font-bold text-rose-900 cursor-pointer">
                  Mark as 🔥 Breaking HOT TOPIC (featured immediately on live wire)
                </label>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Summary *</label>
                <input
                  value={newSummary}
                  onChange={(e) => setNewSummary(e.target.value)}
                  className="account-input"
                  placeholder="Brief 1-2 sentence overview"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Full Story Details *</label>
                <textarea
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  rows={4}
                  className="account-input"
                  placeholder="Provide comprehensive details regarding the accomplishment, alumni involved, and institutional impact..."
                  required
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-soft">
                <button
                  type="button"
                  onClick={() => setShowAddNewsModal(false)}
                  className="px-4 py-2 border border-soft rounded-xl text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-navy hover:bg-slate-800 text-white px-5 py-2 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Publish News
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="card max-w-lg w-full p-6 shadow-2xl">
            <h3 className="text-xl font-black navy">Propose Department Information</h3>
            <p className="text-xs text-slate-500 mt-1">
              Department changes are reviewed by the Super Admin before appearing publicly.
            </p>

            <form onSubmit={handleProposeDeptChange} className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-600">
                  Department Achievements & Research Highlights
                </label>
                <textarea
                  value={editAchievements}
                  onChange={(e) => setEditAchievements(e.target.value)}
                  rows={4}
                  className="account-input mt-1"
                  placeholder="e.g. Received national AI research recognition..."
                  required
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-soft">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 border border-soft rounded-xl text-xs font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-navy text-white px-5 py-2 rounded-xl text-xs font-bold"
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
