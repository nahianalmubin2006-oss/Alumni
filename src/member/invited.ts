import { addDoc, collection } from 'firebase/firestore';
import { db } from '../firebase';
import type { UserProfile } from '../types';

const KEY = 'invited-by';
const store = {
  get: () => { try { return sessionStorage.getItem(KEY) || ''; } catch { return ''; } },
  set: (value: string) => { try { if (value) sessionStorage.setItem(KEY, value); else sessionStorage.removeItem(KEY); } catch { /* the invitation still works */ } },
};
/** Kept until the account exists, also while the Google window is open. */
export const rememberInviter = (uid: string) => /^[\w-]{6,128}$/.test(uid) && store.set(uid);

/** Tells the person who sent the invitation that it worked. Only for a brand-new account, and only once. */
export async function thankInviter(profile: UserProfile) {
  const inviter = store.get();
  if (!inviter || !profile.university) return;
  store.set('');
  const age = Date.now() - new Date(profile.createdAt).getTime();
  if (inviter === profile.uid || !(age < 30 * 60 * 1000)) return;
  await addDoc(collection(db, 'notifications'), {
    recipientId: inviter,
    title: `${profile.name.slice(0, 80)} took the seat you saved`,
    message: `${profile.name.slice(0, 80)} joined from your invitation. Say hello.`,
    type: 'CONNECTION',
    read: false,
    actionUrl: '/account?tab=network',
    createdAt: new Date().toISOString(),
  }).catch(() => undefined);
}
