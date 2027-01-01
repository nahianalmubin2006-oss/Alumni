import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { useData } from '../context/DataContext';
import type { ProfileClaimRequest, VerificationRequest } from '../types';
import { webLink } from '../utils/webLink';
import { askBack, handOver, loadBadgeRequests, loadClaims, refuseClaim, settleBadge } from './store';
import { Ask, Loading, Nothing, Title, useList, when, why, type SectionProps } from './parts';

const STATES = { PENDING: 'Waiting for you', NEEDS_INFO: 'Waiting for their answer', APPROVED: 'Handed over', REJECTED: 'Refused' } as const;
const Proof: React.FC<{ url?: string }> = ({ url }) => {
  const link = webLink(url);
  return link ? <a href={link} target="_blank" rel="noopener noreferrer nofollow" className="link-more break-all">{link} <ExternalLink className="inline w-4 h-4" /></a> : <>No link</>;
};

/** "This is me": who asks for a profile that was opened for them, what they say, and the decision. */
export const Claims: React.FC<SectionProps> = ({ me, say, onCount }) => {
  const { alumni } = useData();
  const list = useList(loadClaims, say);
  const [asking, setAsking] = useState<{ claim: ProfileClaimRequest; what: 'yes' | 'ask' | 'no' } | null>(null);
  const waiting = (list.data || []).filter((c) => c.status === 'PENDING').length;
  useEffect(() => onCount(waiting), [waiting, onCount]);
  const order = { PENDING: 0, NEEDS_INFO: 1, APPROVED: 2, REJECTED: 2 };
  const rows = [...(list.data || [])].sort((a, b) => order[a.status] - order[b.status]);
  const close = () => setAsking(null);
  const done = (text: string) => { say(text); void list.again(); };
  return (
    <>
      <Title title="Profile handovers" text="Some graduates already have a profile here that we opened for them. When one of them asks for it, make sure it is really them, then hand it over." onAgain={list.again} />
      {!list.data ? <Loading /> : rows.length === 0 ? <Nothing>Nobody has asked yet. The button “This is me” is on every profile that has no account.</Nothing> : (
        <ul className="mt-6 space-y-4">
          {rows.map((claim) => {
            const target = alumni.find((a) => a.id === claim.targetAlumniId);
            const open = claim.status === 'PENDING' || claim.status === 'NEEDS_INFO';
            return (
              <li key={claim.id} className={`admin-card ${claim.status === 'PENDING' ? 'is-waiting' : ''}`}>
                <p className="flex flex-wrap items-center gap-2 text-sm text-slate-500"><span className={`admin-tag ${claim.status === 'PENDING' ? 'is-hot' : claim.status === 'APPROVED' ? 'is-good' : ''}`}>{STATES[claim.status]}</span> {when(claim.createdAt)}</p>
                <div className="admin-two mt-3">
                  <div>
                    <h3>The profile</h3>
                    <p className="display text-xl font-bold leading-tight">{claim.targetName}</p>
                    <p>{[claim.department, claim.university, claim.graduationYear].filter(Boolean).join(', ')}</p>
                    {target && <p>{[target.jobRole, target.company, target.city].filter(Boolean).join(', ')}</p>}
                    {target && <a href={`/alumni/view?id=${encodeURIComponent(target.id)}`} target="_blank" rel="noopener" className="link-more">Open it</a>}
                  </div>
                  <div>
                    <h3>Who asks</h3>
                    <p className="display text-xl font-bold leading-tight">{claim.requesterName}</p>
                    <p className="break-all">{claim.requesterEmail} (confirmed)</p>
                    {claim.contact && <p>{claim.contact}</p>}
                    <Proof url={claim.proofUrl} />
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-line break-words">{claim.notes}</p>
                {claim.question && <p className="admin-talk"><b>You asked:</b> {claim.question}</p>}
                {claim.answer && <p className="admin-talk"><b>They answered:</b> {claim.answer}</p>}
                {!open && claim.reviewedBy && <p className="mt-2 text-sm text-slate-500">By {claim.reviewedBy}{claim.reviewerComment && `: ${claim.reviewerComment}`}</p>}
                {open && (claim.requesterId === me.userId
                  ? <p className="mt-3 text-base font-semibold">This is your own request. Another administrator has to decide.</p>
                  : (
                    <div className="mt-4 flex flex-wrap gap-2.5">
                      <button type="button" onClick={() => setAsking({ claim, what: 'yes' })} className="btn btn-primary">Hand it over</button>
                      <button type="button" onClick={() => setAsking({ claim, what: 'ask' })} className="btn btn-secondary">Ask something</button>
                      <button type="button" onClick={() => setAsking({ claim, what: 'no' })} className="btn btn-secondary">Refuse</button>
                    </div>
                  ))}
              </li>
            );
          })}
        </ul>
      )}
      {asking?.what === 'yes' && <Ask title="Is it really them?" text={`${asking.claim.requesterEmail} will own the profile of ${asking.claim.targetName}, with the verified badge, and can change everything on it. Check first: does the name fit, does the link show the same person, would someone at the university confirm it?`} yes="Yes, hand it over" say={say} onClose={close}
        onYes={async () => { await handOver(me, asking.claim, alumni.find((a) => a.id === asking.claim.targetAlumniId)); done('The profile is theirs now.'); }} />}
      {asking?.what === 'ask' && <Ask title="What do you want to know?" text="They see this on their account page and answer there." reason="Your question" mustSay suggestions={['Which session were you in, and your student ID?', 'Can you write to us from your work or university address?', 'Can you send a link to a page with your name and photo?']} yes="Send" say={say} onClose={close}
        onYes={async (text) => { await askBack(me, asking.claim, text); done('Your question is sent.'); }} />}
      {asking?.what === 'no' && <Ask title="Refuse this request?" text="They see your reason, and can ask again." reason="Why" mustSay suggestions={['The link does not show that it is you.', 'The details do not fit this profile.', 'You did not answer our question.']} yes="Refuse" danger say={say} onClose={close}
        onYes={async (text) => { await refuseClaim(me, asking.claim, text); done('Refused.'); }} />}
    </>
  );
};

/** Graduates who sent proof for the verified badge. */
export const Badges: React.FC<SectionProps> = ({ me, say, onCount }) => {
  const list = useList(loadBadgeRequests, say);
  const [refusing, setRefusing] = useState<VerificationRequest | null>(null);
  const count = list.data?.length || 0;
  useEffect(() => onCount(count), [count, onCount]);
  const yes = (request: VerificationRequest) => settleBadge(me, request, true, '').then(() => { say('The badge is given.'); void list.again(); }, (error) => say(why(error), true));
  return (
    <>
      <Title title="Badge requests" text="The badge tells others that someone really studied there. Open the proof before you say yes." onAgain={list.again} />
      {!list.data ? <Loading /> : count === 0 ? <Nothing>No requests are waiting.</Nothing> : (
        <ul className="mt-6 space-y-4">
          {list.data.map((r) => (
            <li key={r.id} className="admin-card is-waiting">
              <p className="display text-xl font-bold">{r.userName}</p>
              <p>{[r.department, r.university, r.batch].filter(Boolean).join(', ')}</p>
              <p className="text-sm text-slate-500 break-all">{[r.userEmail, r.studentId && `ID ${r.studentId}`, when(r.createdAt)].filter(Boolean).join(', ')}</p>
              <p className="mt-2"><Proof url={r.proofUrl} /></p>
              {r.notes && <p className="mt-2 break-words">{r.notes}</p>}
              {r.userId === me.userId && me.role !== 'SUPER_ADMIN' ? <p className="mt-3 font-semibold">This is your own request.</p> : (
                <div className="mt-4 flex flex-wrap gap-2.5">
                  <button type="button" onClick={() => yes(r)} className="btn btn-primary">Give the badge</button>
                  <button type="button" onClick={() => setRefusing(r)} className="btn btn-secondary">Refuse</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {refusing && <Ask title={`Refuse ${refusing.userName}?`} text="They see your reason and can send other proof." reason="Why" mustSay suggestions={['The link could not be opened.', 'The proof does not show your name.']} yes="Refuse" say={say} onClose={() => setRefusing(null)}
        onYes={async (text) => { await settleBadge(me, refusing, false, text); say('Refused.'); void list.again(); }} />}
    </>
  );
};
