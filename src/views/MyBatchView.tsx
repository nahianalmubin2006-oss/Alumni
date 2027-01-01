import React, { useEffect, useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { forgetPlace, placeLeft } from '../community/comeBack';
import { BatchSeats } from '../components/member/BatchSeats';
import { CampusFacts } from '../components/member/CampusFacts';
import { ProfileBuilder } from '../components/member/ProfileBuilder';
import { KindArt } from '../components/community/KindArt';
import { PageHead } from '../components/PageHead';
import { ProfileBatchmates } from '../components/profile/ProfileSections';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { throwCaps } from '../motion/throwCaps';
import { plainKey } from '../member/belonging';
import { thankInviter } from '../member/invited';
import { getUniversityInfo } from '../data/universityInfo';

interface MyBatchViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  pageParams?: Record<string, string>;
}

/** Everything a member can do for their batch and campus, kept apart from their own profile. */
export const MyBatchView: React.FC<MyBatchViewProps> = ({ onNavigate, pageParams }) => {
  const { currentUser, userProfile, loading } = useAuth();
  const { alumni, toggleFollowUniversity } = useData();
  const peers = useMemo(
    () => alumni.filter((a) => a.status === 'APPROVED' && a.userId !== userProfile?.uid && plainKey(a.university) === plainKey(userProfile?.university) && plainKey(a.department) === plainKey(userProfile?.department)),
    [alumni, userProfile]
  );
  useEffect(() => {
    if (userProfile) void thankInviter(userProfile);
  }, [userProfile]);

  // Someone has just joined. That happens once.
  const justJoined = pageParams?.welcome === '1' && Boolean(userProfile?.university);
  useEffect(() => {
    if (!justJoined) return;
    const timer = window.setTimeout(() => throwCaps(), 500);
    return () => window.clearTimeout(timer);
  }, [justJoined]);

  if (loading) return <div className="max-w-5xl mx-auto px-4 py-10"><div className="h-64 rounded-3xl bg-slate-100 animate-pulse" /></div>;
  if (!currentUser || !userProfile?.university || !userProfile.department) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <PageHead title="Your batch" text={currentUser ? 'Tell us where you studied, and your batch appears here.' : 'Join, and see who from your batch is already here.'}>
          <button type="button" onClick={() => onNavigate('account', currentUser ? {} : { mode: 'signup' })} className="btn btn-join">{currentUser ? 'Open my profile' : 'Join my batch'}</button>
        </PageHead>
      </div>
    );
  }
  const left = placeLeft();
  const welcome = pageParams?.welcome === '1';
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <PageHead
        title={welcome ? `Welcome, ${userProfile.name.split(' ')[0]}` : 'Your batch'}
        text={welcome ? currentUser.emailVerified ? 'You are in. This is where your batch comes back together.' : 'You are in. We also sent a link to your email, to confirm the address is yours.' : `Bring ${getUniversityInfo(userProfile.university)?.short || 'your campus'} back together, one person and one story at a time.`}
      >
        <button type="button" onClick={() => onNavigate('account')} className="btn btn-secondary">My profile</button>
      </PageHead>
      <div className="mt-6 sm:mt-10 space-y-5">
        {left && <button type="button" onClick={() => { forgetPlace(); onNavigate(left.kind, left.id ? { id: left.id } : {}); }} className="btn btn-join w-full sm:w-auto">{left.label} <ArrowRight className="w-5 h-5" /></button>}
        <BatchSeats onNavigate={onNavigate} />
        <div className="grid sm:grid-cols-2 gap-3">
          <button type="button" onClick={() => onNavigate('memories')} className="kind-tile push kind-memories"><KindArt kind="memories" /><span className="display text-xl font-bold leading-tight">Put an old photo on the wall</span></button>
          <button type="button" onClick={() => onNavigate('events')} className="kind-tile push kind-events"><KindArt kind="events" /><span className="display text-xl font-bold leading-tight">Plan a reunion</span></button>
        </div>
        <ProfileBuilder />
        <CampusFacts history />
        <ProfileBatchmates profile={userProfile} peers={peers} onToggleFollow={toggleFollowUniversity} onNavigate={onNavigate} />
      </div>
    </div>
  );
};
