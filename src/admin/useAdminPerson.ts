import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { db } from '../firebase';
import type { AdminPerson } from './powers';

/** Who this person is in the admin panel, kept up to date. undefined: not known yet. null: a member like any other. */
export function useAdminPerson(ask = true): AdminPerson | null | undefined {
  const { currentUser, userProfile, isSuperAdmin, loading } = useAuth();
  const [page, setPage] = useState<{ uid: string; data: AdminPerson | null } | null>(null);
  const uid = currentUser?.uid;
  const confirmed = currentUser?.emailVerified;
  useEffect(() => {
    if (!ask || !uid || isSuperAdmin) return;
    if (!confirmed) return setPage({ uid, data: null });
    return onSnapshot(doc(db, 'admins', uid), (found) => setPage({ uid, data: found.exists() ? (found.data() as AdminPerson) : null }), () => setPage({ uid, data: null }));
  }, [ask, uid, isSuperAdmin, confirmed]);
  if (loading) return undefined;
  if (!currentUser) return null;
  if (isSuperAdmin) return { userId: currentUser.uid, name: userProfile?.name || 'Site owner', email: currentUser.email || '', role: 'SUPER_ADMIN', university: '', department: '', can: {} };
  return page && page.uid === uid ? page.data : undefined;
}
