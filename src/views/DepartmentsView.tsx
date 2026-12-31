import React, { useState, useMemo } from 'react';

import { useData } from '../context/DataContext';
import { VERIFIED_DEPARTMENT_SEEDS } from '../data/verifiedDepartments';
import type { Department } from '../types';
import { Flame, Award, Bot, ArrowRight, ArrowLeft } from 'lucide-react';

interface DepartmentsViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
}

const DEPARTMENT_GROUP_META: Record<string, { icon: string }> = {
  Engineering: { icon: '⚙' },
  Science: { icon: '◈' },
  Business: { icon: '৳' },
  Arts: { icon: '✦' },
  Law: { icon: '§' },
  Health: { icon: '✚' },
  Agriculture: { icon: '♧' },
  Other: { icon: '★' },
};

export const DepartmentsView: React.FC<DepartmentsViewProps> = ({ onNavigate, onBack }) => {
  const { news, departments, alumni, students } = useData();
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('All');

  // Hot topics and prize winners across all departments
  const departmentHighlights = useMemo(() => {
    return news
      .filter((n) => n.status === 'PUBLISHED' && (n.isHotTopic || n.alumniPrizeName))
      .slice(0, 3);
  }, [news]);

  const normalizeDepartmentName = (value: string) => value.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

  // Master directory: always show the complete department taxonomy.
  // Verified university offerings are merged from the source-backed catalog and live Firestore.
  const directoryDepartments = useMemo(() => {
    const merged = new Map<string, {
      name: string;
      group: Department['group'];
      universities: Set<string>;
      verified: boolean;
    }>();

    VERIFIED_DEPARTMENT_SEEDS.forEach((d) => {
      const key = normalizeDepartmentName(d.name);
      const existing = merged.get(key);
      if (existing) {
        existing.universities.add(d.university);
        existing.verified = true;
      } else {
        merged.set(key, {
          name: d.name,
          group: d.group,
          universities: new Set([d.university]),
          verified: true,
        });
      }
    });

    departments.forEach((d) => {
      if (d.status === 'Inactive') return;
      const key = normalizeDepartmentName(d.name);
      const existing = merged.get(key);
      if (existing) {
        if (d.university) existing.universities.add(d.university);
        existing.verified = true;
      } else {
        merged.set(key, {
          name: d.name,
          group: (d.group || 'Engineering') as any,
          universities: new Set(d.university ? [d.university] : []),
          verified: true,
        });
      }
    });

    alumni.forEach((a) => {
      if (!a.department || !a.university) return;
      const key = normalizeDepartmentName(a.department);
      const existing = merged.get(key);
      if (existing) {
        existing.universities.add(a.university);
      }
    });

    students.forEach((s) => {
      if (!s.department || !s.university) return;
      const key = normalizeDepartmentName(s.department);
      const existing = merged.get(key);
      if (existing) {
        existing.universities.add(s.university);
      }
    });

    return Array.from(merged.values());
  }, [departments, alumni, students]);

  const filtered = useMemo(() => {
    return directoryDepartments.filter((d) => {
      const matchesGroup = group === 'All' || d.group === group;
      const hay = [d.name, d.group, ...Array.from(d.universities)].join(' ').toLowerCase();
      const matchesSearch = !search || hay.includes(search.trim().toLowerCase());
      return matchesGroup && matchesSearch;
    });
  }, [directoryDepartments, search, group]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-5 py-7 sm:py-10">
      <div className="phone-band [--page-top:1.75rem]">
        <h1 className="page-title">Departments</h1>
        <p className="mt-3 text-lg text-slate-600 max-w-xl">Choose a subject to see which universities teach it and who studied it.</p>
      </div>

      {/* Search & Group Filter */}
      <div className="mt-8">
        <div className="grid md:grid-cols-[1fr_16rem] gap-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search departments"
            className="account-input"
            placeholder="e.g. Pharmacy, Economics, Law"
          />
          <select
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            aria-label="Subject area"
            className="account-input cursor-pointer"
          >
            <option value="All">All subject areas</option>
            <option value="Engineering">Engineering & Technology</option>
            <option value="Science">Science & Life Science</option>
            <option value="Business">Business & Economics</option>
            <option value="Arts">Arts & Social Science</option>
            <option value="Law">Law</option>
            <option value="Health">Health & Medical</option>
            <option value="Agriculture">Agriculture & Veterinary</option>
          </select>
        </div>
      </div>

      <ul className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 border-t border-slate-200">
        {filtered.map((d) => (
          <li key={d.name} className="border-b border-slate-200">
            <button
              type="button"
              onClick={() => onNavigate('departmentUniversities', { dept: d.name, group: d.group })}
              className="w-full py-3.5 flex items-baseline justify-between gap-4 text-left cursor-pointer group"
            >
              <span className="text-base font-semibold text-slate-800 group-hover:text-blue-700">{d.name}</span>
              <span className="text-sm text-slate-500 shrink-0">
                {d.universities.size} {d.universities.size === 1 ? 'university' : 'universities'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
