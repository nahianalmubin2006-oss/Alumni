import React from 'react';
import { BadgeCheck } from 'lucide-react';

interface MemberBadgeProps {
  type?: string;
  verified?: boolean;
}

/** Says whether a person is still studying or has graduated, and whether an administrator checked it. */
export const MemberBadge: React.FC<MemberBadgeProps> = ({ type, verified }) => {
  const base = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-normal whitespace-nowrap border';
  if (type === 'Student') {
    return <span className={`${base} bg-amber-50 text-amber-900 border-amber-200`}>Student</span>;
  }
  if (verified) {
    return (
      <span className={`${base} bg-emerald-50 text-emerald-800 border-emerald-200`}>
        <BadgeCheck className="w-3.5 h-3.5" /> Alumni, verified
      </span>
    );
  }
  return <span className={`${base} bg-slate-50 text-slate-600 border-slate-200`}>Alumni, not verified yet</span>;
};
