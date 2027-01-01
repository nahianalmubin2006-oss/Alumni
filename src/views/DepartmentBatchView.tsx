import React, { useMemo } from 'react';
import { unitOf } from '../data/faculties';
import { Bars, countOf, fieldOf } from '../components/Bars';
import { GradCard } from '../components/GradCard';
import { KnowThisPlace } from '../components/member/CampusFacts';
import { PageHead } from '../components/PageHead';
import { StatTile } from '../components/StatTile';
import { useData } from '../context/DataContext';
import { normalizeDepartmentName } from '../data/initialData';

interface DepartmentBatchViewProps {
  departmentName: string;
  universityName: string;
  batchYear: string;
  batchNumber?: number;
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
}

/** One graduating class: who they are, and where they went. */
export const DepartmentBatchView: React.FC<DepartmentBatchViewProps> = ({ departmentName, universityName, batchYear, batchNumber, onNavigate, onBack }) => {
  const { alumni, batches, news } = useData();

  const uLower = (universityName || '').toLowerCase().trim();
  const dLower = (departmentName || '').toLowerCase().trim();
  const bYear = (batchYear || '').trim();
  const normD = normalizeDepartmentName(departmentName || '');

  const isDuEee =
    uLower === 'university of dhaka' &&
    (normD.includes('electrical') ||
      normD.includes('eee') ||
      normD.includes('appliedphysics') ||
      normD.includes('apece') ||
      normD.includes('ape'));

  // Look up structured batch metadata from DataContext
  const batchInfo = useMemo(() => {
    return batches.find((b) => {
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
      const yrMatch =
        (batchNumber !== undefined && b.batchNumber === batchNumber) ||
        b.year === bYear ||
        (b.id && b.id.endsWith(`-${bYear}`));
      return uMatch && dMatch && yrMatch;
    });
  }, [batches, uLower, dLower, normD, bYear, batchNumber, isDuEee]);

  // Verified alumni from this specific graduation batch
  const batchAlumni = useMemo(() => {
    return alumni.filter((a) => {
      if (a.status && a.status !== 'APPROVED') return false;
      const uniMatch = (a.university || '').toLowerCase().trim() === uLower;
      const aDeptLower = (a.department || '').toLowerCase().trim();
      const aDeptNorm = normalizeDepartmentName(a.department || '');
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

      const yearMatch =
        (batchNumber !== undefined && a.batchNumber === batchNumber) ||
        (!bYear ||
          (a.batch || '').trim() === bYear ||
          (a.graduationYear || '').trim() === bYear ||
          (a.batch || '').includes(bYear) ||
          (a.graduationYear || '').includes(bYear) ||
          (batchInfo?.batchNumber !== undefined && a.batchNumber === batchInfo.batchNumber));

      return uniMatch && deptMatch && yearMatch;
    });
  }, [alumni, uLower, dLower, normD, bYear, batchNumber, batchInfo, isDuEee]);

  const deptBatchNews = useMemo(() => {
    return news
      .filter((n) => {
        if (n.status !== 'PUBLISHED') return false;
        const deptMatch =
          !n.department || normalizeDepartmentName(n.department) === normD;
        const uniMatch =
          !n.university || n.university.toLowerCase() === uLower;
        return deptMatch && uniMatch;
      })
      .sort((a, b) => {
        if (a.isHotTopic && !b.isHotTopic) return -1;
        if (!a.isHotTopic && b.isHotTopic) return 1;
        return (
          new Date(b.publishedAt || b.createdAt).getTime() -
          new Date(a.publishedAt || a.createdAt).getTime()
        );
      });
  }, [news, normD, uLower]);

  const abroad = batchAlumni.filter((a) => a.country && a.country !== 'Bangladesh').length;
  const fields = countOf(batchAlumni.map((a) => fieldOf(a.sector)));
  const join = () => onNavigate('account', { mode: 'signup', type: 'Alumni', uni: universityName, dept: departmentName, year: batchYear });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
      <PageHead
        title={batchInfo?.batchName || `Class of ${batchYear}`}
        back={{ label: `Back to the ${unitOf(universityName)}`, onClick: () => (onBack ? onBack() : onNavigate('departmentProfile', { dept: departmentName, uni: universityName })) }}
        text={[departmentName, universityName, batchInfo?.sessionName ? `session ${batchInfo.sessionName}` : `class of ${batchYear}`].join(', ')}
      >
        <button type="button" onClick={join} className="btn btn-join">This is my batch</button>
      </PageHead>

      {batchInfo?.historicalMilestones && (
        <p className="batch-memory"><b>To remember</b>{batchInfo.historicalMilestones}{batchInfo.addedBy && <span>Added by {batchInfo.addedBy}</span>}</p>
      )}

      {batchAlumni.length > 0 && (
        <div className="grid grid-cols-3 gap-3 mt-6">
          <StatTile value={batchAlumni.length} label={batchAlumni.length === 1 ? 'graduate here' : 'graduates here'} />
          {batchInfo?.intakeCapacity ? <StatTile value={batchInfo.intakeCapacity} label="seats in the batch" /> : <StatTile value={fields.length} label={fields.length === 1 ? 'field of work' : 'fields of work'} />}
          <StatTile value={abroad} label="live abroad" />
        </div>
      )}

      <section className="mt-10">
        <h2 className="section-title">{batchAlumni.length > 0 ? 'Who is here' : 'Nobody is here yet'}</h2>
        {batchAlumni.length > 0 ? (
          <ul className="mt-5 grid sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {batchAlumni.map((person) => <GradCard key={person.id} person={person} onOpen={() => onNavigate('alumniProfile', { id: person.id, name: person.name })} />)}
          </ul>
        ) : (
          <div className="shelf-empty mt-5"><p className="text-lg text-slate-600">Every batch page starts with one name. It could be yours.</p><button type="button" onClick={join} className="btn btn-join mt-4">Be the first</button></div>
        )}
      </section>

      {batchAlumni.length > 2 && (
        <div className="mt-8 grid lg:grid-cols-2 gap-4 sm:gap-6">
          <Bars title="What they do" rows={fields} />
          <Bars title="Where they live" rows={countOf(batchAlumni.map((a) => a.country))} />
        </div>
      )}

      <KnowThisPlace university={universityName} department={departmentName} year={batchYear} onNavigate={onNavigate} className="mt-8" />

      {deptBatchNews.length > 0 && (
        <section className="mt-10">
          <h2 className="section-title">In the news</h2>
          <ul className="mt-3 divide-y divide-slate-200">
            {deptBatchNews.slice(0, 4).map((item) => (
              <li key={item.id} className="py-4"><button type="button" onClick={() => onNavigate('newsDetail', { id: item.id })} className="entry-title text-lg font-bold navy leading-snug">{item.title}</button><p className="mt-1 text-base text-slate-600 line-clamp-2">{item.summary || item.content.slice(0, 160)}</p></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
