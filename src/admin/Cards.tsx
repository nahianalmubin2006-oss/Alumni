import React, { useEffect } from 'react';
import { FINISHES } from '../card/drawCard';
import { loadWishes } from '../card/wishes';
import { getUniversityInfo } from '../data/universityInfo';
import { Loading, Nothing, Title, useList, when, type SectionProps } from './parts';

/** Who would like a real card: how many, in which finish, and from where. */
export const Cards: React.FC<SectionProps> = ({ say, onCount }) => {
  const list = useList(loadWishes, say);
  useEffect(() => onCount(0), [onCount]);
  const wishes = list.data || [];
  const short = (name: string) => getUniversityInfo(name)?.short || name || 'no university';
  const places = Object.entries(wishes.reduce<Record<string, number>>((sum, w) => ({ ...sum, [short(w.university)]: (sum[short(w.university)] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
  return (
    <>
      <Title title="Card wishes" text="People who would like a real card. Nobody has ordered or paid anything." onAgain={list.again} />
      {!list.data ? <Loading /> : wishes.length === 0 ? <Nothing>Nobody yet. The button is under everyone’s own card.</Nothing> : (
        <>
          <ul className="admin-figures">
            <li><b className="display">{wishes.length}</b><span>want one</span></li>
            {FINISHES.map(({ id, name }) => <li key={id}><b className="display">{wishes.filter((w) => w.finish === id).length}</b><span>{name}</span></li>)}
          </ul>
          <p className="mt-5 text-base">{places.map(([name, count]) => `${name} ${count}`).join(', ')}</p>
          <ul className="admin-list mt-5">{wishes.map((w) => <li key={w.id} className="admin-person"><span className="flex-1 min-w-0"><b className="block truncate">{w.name}</b><span className="block text-sm text-slate-500">{[short(w.university), FINISHES.find((f) => f.id === w.finish)?.name].filter(Boolean).join(', ')}</span></span><span className="text-sm text-slate-500">{when(w.createdAt)}</span></li>)}</ul>
        </>
      )}
    </>
  );
};
