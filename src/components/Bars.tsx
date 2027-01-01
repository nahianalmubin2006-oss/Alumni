import React, { useState } from 'react';

/** Many names for the same kind of work, gathered into a few. */
export function fieldOf(sector?: string): string {
  const text = sector || '';
  if (!text) return '';
  if (/academia|research|education/i.test(text)) return 'Teaching and research';
  if (/software|technology|IT\b|information|cyber|cloud/i.test(text)) return 'Software and technology';
  if (/government|public|civil service/i.test(text)) return 'Government';
  if (/bank|financ|fintech/i.test(text)) return 'Banking and finance';
  if (/telecom/i.test(text)) return 'Telecommunications';
  if (/semiconductor|electronic|energy|power/i.test(text)) return 'Energy and electronics';
  if (/entrepreneur|founder/i.test(text)) return 'Their own business';
  return text;
}

export const countOf = (values: Array<string | undefined>): Array<[string, number]> => {
  const counts = new Map<string, number>();
  values.forEach((value) => value?.trim() && counts.set(value.trim(), (counts.get(value.trim()) || 0) + 1));
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};

interface BarsProps {
  title: string;
  rows: Array<[name: string, count: number]>;
  chosen?: string;
  onPick?: (name: string) => void;
}

/** A short list with a bar for each line. Says more than a pie, and fits a phone. */
export const Bars: React.FC<BarsProps> = ({ title, rows, chosen, onPick }) => {
  const [all, setAll] = useState(false);
  if (rows.length === 0) return null;
  const most = rows[0][1];
  return (
    <section className="card p-5 sm:p-7">
      <h2 className="display text-2xl font-bold navy">{title}</h2>
      <ul className="mt-4 space-y-3.5">
        {rows.slice(0, all ? 40 : 6).map(([name, count]) => {
          const inside = (
            <>
              <span className="flex justify-between gap-3 text-base"><span className="font-semibold text-slate-800">{name}</span><span className="text-slate-500 tabular-nums">{count}</span></span>
              <span className="bar-track"><span data-grow className={chosen === name ? 'is-chosen' : ''} style={{ width: `${Math.max(4, (count / most) * 100)}%` }} /></span>
            </>
          );
          return <li key={name}>{onPick ? <button type="button" aria-pressed={chosen === name} onClick={() => onPick(name)} className="w-full text-left cursor-pointer">{inside}</button> : inside}</li>;
        })}
      </ul>
      {rows.length > 6 && <button type="button" onClick={() => setAll(!all)} className="link-more mt-4">{all ? 'Show fewer' : `Show ${Math.min(40, rows.length) - 6} more`}</button>}
    </section>
  );
};
