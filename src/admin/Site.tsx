import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useData } from '../context/DataContext';
import type { PlatformSetting } from '../types';
import { webLink } from '../utils/webLink';
import { ROLE_NAMES } from './powers';
import { loadLog, saveSettings } from './store';
import { Ask, Field, Loading, Nothing, Title, useList, why, type SectionProps } from './parts';

const SWITCHES = [
  { key: 'allowRegistrations', name: 'New people can join', on: 'Anyone can open an account.', off: 'Nobody new can join. Members go on as before.' },
  { key: 'maintenanceMode', name: 'Closed for maintenance', on: 'Visitors see “We will be back soon”. Only you see the site.', off: 'The site is open.' },
] as const;

/** What only the owner decides, for the whole site. */
export const Settings: React.FC<SectionProps> = ({ me, say, onCount }) => {
  const { platformSettings: now } = useData();
  const [line, setLine] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [picture, setPicture] = useState({ name: '', url: '' });
  const [closing, setClosing] = useState(false);
  useEffect(() => onCount(0), [onCount]);
  const save = (changes: Partial<PlatformSetting>, text = 'Saved.') => saveSettings(me, changes).then(() => say(text), (error) => say(why(error), true));
  const pictures = now.defaultProfilePictures || [];
  const shownLine = line ?? now.announcement ?? '';
  const shownLink = link ?? now.announcementLink ?? '';
  const isOn = (key: 'allowRegistrations' | 'maintenanceMode') => (key === 'allowRegistrations' ? now.allowRegistrations !== false : now.maintenanceMode === true);

  const announce = (event: React.FormEvent) => {
    event.preventDefault();
    const address = shownLink.trim().startsWith('/') ? shownLink.trim() : webLink(shownLink);
    if (shownLink.trim() && !address) return say('The link must start with https:// or with / for a page of this site.', true);
    void save({ announcement: shownLine.trim(), announcementLink: address }, shownLine.trim() ? 'Everyone sees it now.' : 'The line is gone.').then(() => { setLine(null); setLink(null); });
  };
  const addPicture = (event: React.FormEvent) => {
    event.preventDefault();
    const url = webLink(picture.url);
    if (!url) return say('The picture must be a web address.', true);
    void save({ defaultProfilePictures: [...pictures, { id: `profile-default-${Date.now()}`, name: picture.name.trim(), url }] }).then(() => setPicture({ name: '', url: '' }));
  };
  return (
    <>
      <Title title="Site settings" text="These count for everyone, at once." />
      <ul className="admin-list mt-6">
        {SWITCHES.map(({ key, name, on, off }) => (
          <li key={key} className="admin-person">
            <span className="flex-1"><b className="block">{name}</b><span className="block text-sm text-slate-500">{isOn(key) ? on : off}</span></span>
            <button type="button" role="switch" aria-checked={isOn(key)} aria-label={name} onClick={() => (key === 'maintenanceMode' && !isOn(key) ? setClosing(true) : save({ [key]: !isOn(key) }))} className="admin-switch"><i /></button>
          </li>
        ))}
      </ul>
      <form onSubmit={announce} className="admin-card mt-6">
        <h2 className="display text-xl font-bold">A line on top of every page</h2>
        <p className="text-base text-slate-600">For news that everyone should see, such as a reunion. Empty takes it away.</p>
        <Field label="What it says"><input maxLength={160} value={shownLine} onChange={(e) => setLine(e.target.value)} className="account-input text-base" /></Field>
        <Field label="Where it leads" hint="A page of this site, such as /events, or a web address. May stay empty."><input maxLength={400} value={shownLink} onChange={(e) => setLink(e.target.value)} className="account-input text-base" /></Field>
        <button type="submit" disabled={line === null && link === null} className="btn btn-primary mt-4">Save</button>
      </form>
      <form onSubmit={addPicture} className="admin-card mt-6">
        <h2 className="display text-xl font-bold">Ready-made profile pictures</h2>
        <p className="text-base text-slate-600">Members without a photo can pick one of these. At most 12.</p>
        {pictures.length > 0 && <ul className="mt-4 flex flex-wrap gap-4">{pictures.map((p) => <li key={p.id} className="text-center"><img src={p.url} alt={p.name} className="w-20 h-20 rounded-full object-cover bg-slate-100" /><button type="button" onClick={() => save({ defaultProfilePictures: pictures.filter((one) => one.id !== p.id) })} aria-label={`Remove ${p.name}`} className="btn btn-secondary btn-compact mt-2"><Trash2 className="w-4 h-4" /></button></li>)}</ul>}
        {pictures.length < 12 && (
          <div className="grid sm:grid-cols-2 gap-x-4">
            <Field label="Name"><input required maxLength={60} value={picture.name} onChange={(e) => setPicture({ ...picture, name: e.target.value })} className="account-input text-base" /></Field>
            <Field label="Web address of the picture"><input required maxLength={500} value={picture.url} onChange={(e) => setPicture({ ...picture, url: e.target.value })} className="account-input text-base" /></Field>
          </div>
        )}
        {pictures.length < 12 && <button type="submit" className="btn btn-primary mt-4">Add the picture</button>}
      </form>
      {closing && <Ask title="Close the whole site?" text="Every visitor and member sees only “We will be back soon” until you open it again here." yes="Close the site" danger say={say} onClose={() => setClosing(false)} onYes={() => saveSettings(me, { maintenanceMode: true }).then(() => say('The site is closed.'))} />}
    </>
  );
};

const DID: Record<string, string> = {
  BANNED: 'banned', UNBANNED: 'let back in', BADGE_GIVEN: 'gave the badge to', BADGE_REMOVED: 'took the badge from', BADGE_REFUSED: 'refused the badge for', MEMBER_DELETED: 'deleted the data of',
  HANDED_OVER: 'handed over the profile of', HANDOVER_QUESTION: 'asked about the profile of', HANDOVER_REFUSED: 'refused to hand over the profile of',
  ADMIN_ADDED: 'appointed', ADMIN_REMOVED: 'removed as administrator', ADMIN_WORK_CHANGED: 'changed the work of',
  UNIVERSITY_ADDED: 'added', UNIVERSITY_EDITED: 'edited', DEPARTMENT_EDITED: 'edited', BATCH_EDITED: 'edited', CHANGE_SUGGESTED: 'suggested a change for',
  SUGGESTION_USED: 'used a suggestion about', SUGGESTION_REFUSED: 'refused a suggestion about', PROFILE_ADDED: 'opened a profile for', PROFILE_EDITED: 'edited the open profile of', PROFILE_HIDDEN: 'hid the open profile of',
  ENTRY_APPROVED: 'put online', ENTRY_REFUSED: 'did not put online', ENTRY_REMOVED: 'removed', REPORT_SETTLED: 'settled a report about', SETTINGS_CHANGED: 'changed the settings of',
};

/** Who did what. Nobody can change a line, not even the owner. */
export const Log: React.FC<SectionProps> = ({ me, say, onCount }) => {
  const list = useList(() => loadLog(me), say);
  const [who, setWho] = useState('');
  useEffect(() => onCount(0), [onCount]);
  const people = [...new Set((list.data || []).map((l) => l.actorName))];
  const rows = (list.data || []).filter((l) => !who || l.actorName === who);
  return (
    <>
      <Title title="What was done" text="Every step an administrator takes is written down here, and nobody can change or delete a line." onAgain={list.again} />
      {people.length > 1 && <label className="block mt-6 max-w-sm"><span className="sr-only">Who</span><select value={who} onChange={(e) => setWho(e.target.value)} className="account-input text-base"><option value="">Everyone</option>{people.map((name) => <option key={name}>{name}</option>)}</select></label>}
      {!list.data ? <Loading /> : rows.length === 0 ? <Nothing>Nothing has been done yet.</Nothing> : (
        <ol className="admin-log mt-6">{rows.map((l) => (
          <li key={l.id}><p><b>{l.actorName}</b> {DID[l.action] || l.action.toLowerCase().replace(/_/g, ' ')} <b>{l.targetName}</b></p>{l.details && <p className="text-slate-600 break-words">{l.details}</p>}<p className="text-sm text-slate-500">{ROLE_NAMES[l.actorRole] || l.actorRole}, {new Date(l.createdAt).toLocaleString()}</p></li>
        ))}</ol>
      )}
    </>
  );
};
