import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import type { UserProfile } from '../types';
import type { FinishId } from './drawCard';

/** Someone who would like the card in their hand. It is not an order: nothing is paid or promised. */
export interface Wish { id: string; name: string; university: string; finish: FinishId; createdAt: string }

export const hasWish = async (uid: string) => (await getDoc(doc(db, 'cardWishes', uid))).exists();
export const makeWish = (person: UserProfile, finish: FinishId) =>
  setDoc(doc(db, 'cardWishes', person.uid), { name: person.name, university: person.university || '', finish, createdAt: new Date().toISOString() });
export const dropWish = (uid: string) => deleteDoc(doc(db, 'cardWishes', uid));
export const loadWishes = async (): Promise<Wish[]> =>
  (await getDocs(query(collection(db, 'cardWishes'), limit(1000)))).docs.map((d) => ({ ...(d.data() as Wish), id: d.id })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
