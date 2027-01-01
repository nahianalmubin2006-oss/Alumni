import React from 'react';
import type { Kind } from '../../community/types';

export type ArtKind = Kind | 'nearby' | 'network';

/** A small moving picture for each part of the community. */
export const KindArt: React.FC<{ kind: ArtKind; className?: string }> = ({ kind, className = '' }) => (
  <svg viewBox="0 0 120 120" aria-hidden="true" className={`kind-art ${className}`}>
    {kind === 'events' && (
      <>
        <rect x="18" y="26" width="84" height="76" rx="14" className="art-paper" />
        <path d="M18 48V40a14 14 0 0 1 14-14h56a14 14 0 0 1 14 14v8z" className="art-strong" />
        <path d="M40 16v18M80 16v18" className="art-line" />
        {[0, 1, 2, 3, 4, 5].map((i) => <circle key={i} cx={38 + (i % 3) * 22} cy={64 + Math.floor(i / 3) * 20} r="6" className={i === 4 ? 'art-hot' : 'art-dot'} />)}
      </>
    )}
    {kind === 'jobs' && (
      <>
        <path d="M30 104V30a8 8 0 0 1 8-8h44a8 8 0 0 1 8 8v74z" className="art-strong" />
        <g className="art-door"><path d="M38 104V36a6 6 0 0 1 6-6h32a6 6 0 0 1 6 6v68z" className="art-paper" /><circle cx="73" cy="70" r="4" className="art-hot" /></g>
        <path d="M14 104h92" className="art-line" />
      </>
    )}
    {kind === 'questions' && (
      <>
        <path d="M14 34a14 14 0 0 1 14-14h46a14 14 0 0 1 14 14v20a14 14 0 0 1-14 14H42L24 82V67a14 14 0 0 1-10-13z" className="art-paper" />
        <path d="M43 38a8.500 8.500 0 1 1 11 8c-2.500 1-3.500 2-3.500 5M50.500 58v.2" className="art-line art-ink" />
        <g className="art-reply"><path d="M106 68a12 12 0 0 0-12-12H62a12 12 0 0 0-12 12v14a12 12 0 0 0 12 12h20l16 12V93a12 12 0 0 0 8-11z" className="art-hotfill" /><path d="m68 75 7 7 13-14" className="art-line art-ink" /></g>
      </>
    )}
    {kind === 'memories' && (
      <>
        <g className="art-photo-back"><rect x="36" y="20" width="62" height="72" rx="7" className="art-strong" /></g>
        <g className="art-photo"><rect x="20" y="30" width="64" height="74" rx="7" className="art-paper" /><rect x="27" y="37" width="50" height="46" rx="4" className="art-hotfill" /><path d="m27 76 15-17 12 12 9-9 14 15v6H27z" className="art-strong" /><circle cx="64" cy="49" r="5" className="art-paper" /></g>
      </>
    )}
    {kind === 'nearby' && (
      <>
        {[48, 32, 16].map((r) => <circle key={r} cx="60" cy="60" r={r} className="art-ring" />)}
        <g className="art-sweep"><path d="M60 60 60 12a48 48 0 0 1 40 22z" className="art-beam" /></g>
        <circle cx="60" cy="60" r="7" className="art-hot" />
        <circle cx="84" cy="42" r="6" className="art-paper art-blip" /><circle cx="38" cy="80" r="6" className="art-paper art-blip art-later" /><circle cx="34" cy="38" r="5" className="art-paper art-blip art-last" />
      </>
    )}
    {kind === 'network' && (
      <>
        <path d="M34 40 84 30M34 40l26 42M84 30 60 82M84 30l16 46" className="art-line" />
        <circle cx="34" cy="40" r="13" className="art-paper" /><circle cx="84" cy="30" r="11" className="art-hot" /><circle cx="60" cy="84" r="15" className="art-paper" /><circle cx="101" cy="78" r="8" className="art-paper" />
      </>
    )}
  </svg>
);
