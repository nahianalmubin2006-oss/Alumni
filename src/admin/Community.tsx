import React, { useEffect, useState } from 'react';
import { decide, loadForReview, loadStories, NAMES, removeEntry, settleReport, settleStory, type Report } from '../community/store';
import { whenText, type Entry } from '../community/types';
import type { NewsArticle } from '../types';
import { webLink } from '../utils/webLink';
import { isStaff } from './powers';
import { log } from './store';
import { Ask, Loading, Nothing, Title, useList, when, why, type SectionProps } from './parts';

const Row: React.FC<{ entry: Entry; children: React.ReactNode; waiting?: boolean }> = ({ entry, children, waiting }) => {
  const link = webLink(entry.link);
  return (
    <li className={`admin-card ${waiting ? 'is-waiting' : ''}`}>
      <p className="text-sm text-slate-500"><span className="admin-tag">{NAMES[entry.kind]}</span> {entry.authorName}, {[entry.authorUniversity, entry.authorYear].filter(Boolean).join(' ')}, {when(entry.createdAt)}</p>
      <p className="mt-2 display text-xl font-bold break-words">{entry.title}</p>
      <p className="text-slate-600">{[entry.startsAt && whenText(entry.startsAt), entry.company, entry.isOnline ? 'online' : entry.place, entry.jobType, entry.closesOn && `until ${entry.closesOn}`].filter(Boolean).join(', ')}</p>
      {entry.imageUrl?.startsWith('data:image/jpeg') && <img src={entry.imageUrl} alt="" className="mt-3 max-h-56 rounded-xl" />}
      {entry.text && <p className="mt-2 whitespace-pre-line break-words">{entry.text}</p>}
      {link && <p className="mt-2 break-all"><a href={link} target="_blank" rel="noopener noreferrer nofollow" className="link-more">{link}</a></p>}
      <div className="mt-4 flex flex-wrap gap-2.5">{children}</div>
    </li>
  );
};

const where = (item: Report) => (item.kind === 'members' ? `/alumni/view?id=${encodeURIComponent(item.entryId)}` : `/${item.kind}?id=${item.entryId}`);

/** What members sent in, what was reported, and what went online lately. */
export const Community: React.FC<SectionProps> = ({ me, say, onCount }) => {
  const list = useList(loadForReview, say);
  const stories = useList<NewsArticle[]>(() => (isStaff(me, 'content') ? loadStories() : Promise.resolve([])), say);
  const [removing, setRemoving] = useState<Entry | null>(null);
  const data = list.data;
  const count = (data ? data.waiting.length + data.reports.length : 0) + (stories.data?.length || 0);
  useEffect(() => onCount(count), [count, onCount]);
  const again = () => { void list.again(); void stories.again(); };
  const act = (work: Promise<unknown>, action: string, name: string, id: string, text: string) => work.then(async () => { say(text); await log(me, action, { type: 'COMMUNITY', id, name }); again(); }, (error) => say(why(error), true));
  const heading = (text: string, total: number) => <h2 className="mt-9 mb-3 text-lg font-bold">{text} ({total})</h2>;
  return (
    <>
      <Title title="Community" text="Events and jobs go online only after you say yes. Be careful with jobs that ask for money." onAgain={again} />
      {!data ? <Loading /> : (
        <>
          {heading('Waiting for you', data.waiting.length + (stories.data?.length || 0))}
          {data.waiting.length + (stories.data?.length || 0) === 0 && <Nothing>Nothing is waiting.</Nothing>}
          <ul className="space-y-4">
            {data.waiting.map((entry) => (
              <Row key={entry.id} entry={entry} waiting>
                <button type="button" onClick={() => act(decide(entry, true), 'ENTRY_APPROVED', entry.title, entry.id, 'It is online.')} className="btn btn-primary">Put it online</button>
                <button type="button" onClick={() => act(decide(entry, false), 'ENTRY_REFUSED', entry.title, entry.id, 'It stays away.')} className="btn btn-secondary">No</button>
              </Row>
            ))}
            {stories.data?.map((story) => (
              <li key={story.id} className="admin-card is-waiting">
                <p className="text-sm text-slate-500"><span className="admin-tag">story</span> {story.authorName}, {when(story.createdAt)}</p>
                <p className="mt-2 display text-xl font-bold break-words">{story.title}</p>
                <p className="mt-2 whitespace-pre-line break-words line-clamp-6">{story.content || story.summary}</p>
                <div className="mt-4 flex gap-2.5">
                  <button type="button" onClick={() => act(settleStory(story, true), 'ENTRY_APPROVED', story.title, story.id, 'It is online.')} className="btn btn-primary">Put it online</button>
                  <button type="button" onClick={() => act(settleStory(story, false), 'ENTRY_REFUSED', story.title, story.id, 'It stays away.')} className="btn btn-secondary">No</button>
                </div>
              </li>
            ))}
          </ul>
          {heading('Reported by members', data.reports.length)}
          {data.reports.length === 0 && <Nothing>No reports.</Nothing>}
          <ul className="space-y-4">{data.reports.map((item) => (
            <li key={item.id} className="admin-card is-waiting">
              <p className="font-bold text-rose-700">{item.reason}</p>
              <p className="mt-1 break-words">{item.title}</p>
              <p className="text-sm text-slate-500">{item.kind === 'members' ? 'a profile' : item.answerId ? 'an answer' : NAMES[item.kind]}, {when(item.createdAt)}</p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <a href={where(item)} target="_blank" rel="noopener" className="btn btn-secondary">Open it</a>
                {item.kind !== 'members' && <button type="button" onClick={() => act(settleReport(item, true), 'ENTRY_REMOVED', item.title, item.entryId, 'It is gone.')} className="btn btn-danger">Remove it</button>}
                <button type="button" onClick={() => act(settleReport(item, false), 'REPORT_SETTLED', item.title, item.entryId, 'Settled.')} className="btn btn-secondary">{item.kind === 'members' ? 'Done with this' : 'It is fine'}</button>
              </div>
              {item.kind === 'members' && <p className="mt-3 text-sm text-slate-500">To close this account, find the person under Members.</p>}
            </li>
          ))}</ul>
          {heading('Lately online', data.recent.length)}
          <ul className="space-y-4">{data.recent.map((entry) => <Row key={entry.id} entry={entry}><button type="button" onClick={() => setRemoving(entry)} className="btn btn-secondary">Remove</button></Row>)}</ul>
        </>
      )}
      {removing && <Ask title="Remove this for good?" text={removing.title} yes="Remove" danger say={say} onClose={() => setRemoving(null)} onYes={async () => { await removeEntry(removing); say('It is gone.'); await log(me, 'ENTRY_REMOVED', { type: 'COMMUNITY', id: removing.id, name: removing.title }); again(); }} />}
    </>
  );
};
