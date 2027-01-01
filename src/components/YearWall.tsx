import React, { useMemo } from 'react';
import { X } from 'lucide-react';

interface YearWallProps {
  /** How many graduates each year has. */
  counts: Map<number, number>;
  value: number | null;
  onChange: (year: number | null) => void;
}

/** Every graduating year as a bar. Sliding a finger along them picks one. */
export const YearWall: React.FC<YearWallProps> = ({ counts, value, onChange }) => {
  const years = useMemo(() => {
    const known = [...counts.keys()].sort((a, b) => a - b);
    return known.length ? Array.from({ length: known[known.length - 1] - known[0] + 1 }, (_, i) => known[0] + i) : [];
  }, [counts]);
  if (years.length < 5) return null;
  const tallest = Math.max(...counts.values());
  const first = years[0];
  const last = years[years.length - 1];
  const here = value === null ? 0 : counts.get(value) || 0;
  return (
    <section className="year-wall" aria-label="Graduation years">
      <div className="flex items-end justify-between gap-3 min-h-12">
        {value === null ? (
          <h2 className="display text-xl sm:text-2xl font-bold navy">Slide to your year</h2>
        ) : (
          <>
            <h2 className="display text-xl sm:text-2xl font-bold navy">Class of <span key={value} className="year-now">{value}</span></h2>
            <button type="button" onClick={() => onChange(null)} className="link-more"><X className="w-4 h-4" /> All years</button>
          </>
        )}
      </div>
      <div className="year-bars">
        {years.map((year, index) => (
          <span key={year} aria-hidden="true" className={year === value ? 'is-chosen' : value === null ? '' : 'is-quiet'} style={{ ['--i' as string]: index }}>
            <i style={{ height: `${counts.get(year) ? 16 + (counts.get(year)! / tallest) * 84 : 5}%` }} />
          </span>
        ))}
        <input
          type="range" min={first} max={last} step={1}
          value={value ?? Math.round((first + last) / 2)}
          onChange={(event) => onChange(Number(event.target.value))}
          // A tap on the year the slider already stands on changes nothing, so it is caught here.
          onClick={(event) => value === null && onChange(Number(event.currentTarget.value))}
          aria-label="Graduation year"
          aria-valuetext={value === null ? 'All years' : `${value}, ${here} ${here === 1 ? 'graduate' : 'graduates'}`}
        />
      </div>
      <div className="flex justify-between text-sm text-slate-500 tabular-nums" aria-hidden="true">
        {years.filter((year) => year % 10 === 0 || year === first).filter((year, i, all) => i !== 1 || year - all[0] > 4).map((year) => <span key={year}>{year}</span>)}
        <span>{last}</span>
      </div>
    </section>
  );
};
