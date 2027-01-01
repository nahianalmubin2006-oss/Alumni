import React, { useCallback, useEffect, useState } from 'react';
import { decide, loadForReview, NAMES, removeEntry, settleReport, type Report } from '../../community/store';
import { whenText, type Entry } from '../../community/types';
import { webLink } from '../../utils/webLink';

const small = 'px-3.5 py-2 rounded-xl text-sm font-bold cursor-pointer transition';

const Row: React.FC<{ entry: Entry; children: React.ReactNode }> = ({ entry, children }) => {
  const link = webLink(entry.link);
  return (
    <li className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-slate-800">
      <p className="text-sm text-slate-400">{NAMES[entry.kind]} · {entry.authorName}, {[entry.authorUniversity, entry.authorYear].filter(Boolean).join(' ')} · {new Date(entry.createdAt).toLocaleString()}</p>
      <p className="mt-1 text-lg font-bold text-white break-words">{entry.title}</p>
      <p className="text-sm text-slate-300">{[entry.startsAt && whenText(entry.startsAt), entry.company, entry.isOnline ? 'online' : entry.place, entry.jobType, entry.closesOn && `until ${entry.closesOn}`].filter(Boolean).join(' · ')}</p>
      {entry.imageUrl?.startsWith('data:image/jpeg') && <img src={entry.imageUrl} alt="" className="mt-3 max-h-56 rounded-xl" />}
      {entry.text && <p className="mt-2 text-sm text-slate-300 whitespace-pre-line break-words">{entry.text}</p>}
      {link && <p className="mt-2 text-sm break-all"><a href={link} target="_blank" rel="noopener noreferrer nofollow" className="text-blue-300 underline">{link}</a></p>}
      <div className="mt-4 flex flex-wrap gap-2">{children}</div>
    </li>
  );
};

/** What members sent in, what was reported, and what went online lately. */
export const CommunityQueue: React.FC<{ onCount: (count: number) => void }> = ({ onCount }) => {
  const [data, setData] = useState<{ waiting: Entry[]; recent: Entry[]; reports: Report[] } | null>(null);
  const [problem, setProblem] = useState('');
  const load = useCallback(() => loadForReview().then((found) => {
    setData(found);
    setProblem('');
    onCount(found.waiting.length + found.reports.length);
  }, () => setProblem('This could not be loaded. Sign in with the owner’s Google account and try again.')), [onCount]);
  useEffect(() => { void load(); }, [load]);
  const act = (work: Promise<unknown>) => work.then(load, () => setProblem('That did not work. Try again.'));

  const heading = (text: string, count: number) => <h2 className="mt-8 mb-3 text-lg font-bold text-white">{text} <span className="text-slate-400">({count})</span></h2>;
  return (
    <div>
      <h1 className="text-2xl font-black tracking-tight text-white">Community</h1>
      <p className="text-sm text-slate-400 mt-1">Events and jobs go online only after you say yes. Be careful with jobs that ask for money.</p>
      {problem && <p role="alert" className="mt-4 text-sm font-bold text-rose-300">{problem}</p>}
      {data && (
        <>
          {heading('Waiting for you', data.waiting.length)}
          {data.waiting.length === 0 && <p className="text-sm text-slate-400">Nothing is waiting.</p>}
          <ul className="space-y-3">{data.waiting.map((entry) => (
            <Row key={entry.id} entry={entry}>
              <button type="button" onClick={() => act(decide(entry, true))} className={`${small} bg-emerald-600 hover:bg-emerald-500 text-white`}>Put it online</button>
              <button type="button" onClick={() => act(decide(entry, false))} className={`${small} bg-slate-800 hover:bg-slate-700 text-slate-200`}>No</button>
            </Row>
          ))}</ul>
          {heading('Reported by members', data.reports.length)}
          {data.reports.length === 0 && <p className="text-sm text-slate-400">No reports.</p>}
          <ul className="space-y-3">{data.reports.map((item) => (
            <li key={item.id} className="p-4 sm:p-5 rounded-2xl bg-slate-900 border border-amber-500/40">
              <p className="text-sm font-bold text-amber-300">{item.reason}</p>
              <p className="mt-1 text-base text-white break-words">{item.title}</p>
              <p className="text-sm text-slate-400">{item.answerId ? 'an answer' : NAMES[item.kind]}, <a href={`/${item.kind}?id=${item.entryId}`} target="_blank" rel="noopener" className="text-blue-300 underline">open it</a></p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => act(settleReport(item, true))} className={`${small} bg-rose-600 hover:bg-rose-500 text-white`}>Remove it</button>
                <button type="button" onClick={() => act(settleReport(item, false))} className={`${small} bg-slate-800 hover:bg-slate-700 text-slate-200`}>It is fine</button>
              </div>
            </li>
          ))}</ul>
          {heading('Lately online', data.recent.length)}
          <ul className="space-y-3">{data.recent.map((entry) => (
            <Row key={entry.id} entry={entry}><button type="button" onClick={() => window.confirm(`Remove "${entry.title}" for good?`) && act(removeEntry(entry))} className={`${small} bg-slate-800 hover:bg-rose-600 text-slate-200`}>Remove</button></Row>
          ))}</ul>
        </>
      )}
    </div>
  );
};
