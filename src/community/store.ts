import {
  addDoc, arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, limit, query, setDoc, startAfter, updateDoc, where, writeBatch,
  type QueryConstraint,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { AppNotification, NewsArticle, UserProfile } from '../types';
import { newId, WAITS, type Answer, type Entry, type Kind } from './types';

export const NAMES: Record<Kind, string> = { events: 'event', jobs: 'job', questions: 'question', memories: 'memory' };
const read = (kind: Kind, id: string, data: object) => ({ people: [], answeredBy: [], closed: false, ...data, id, kind }) as unknown as Entry;

/** One page of a list, newest first. Filters are exact matches, so no index has to be set up for them. */
export async function loadEntries(kind: Kind, filters: Record<string, string>, size: number, after?: string): Promise<Entry[]> {
  const parts: QueryConstraint[] = [where('status', '==', 'PUBLISHED'), ...Object.entries(filters).map(([field, value]) => where(field, '==', value))];
  if (after) parts.push(startAfter(await getDoc(doc(db, kind, after))));
  const found = await getDocs(query(collection(db, kind), ...parts, limit(size)));
  return found.docs.map((d) => read(kind, d.id, d.data()));
}

export async function loadOne(kind: Kind, id: string): Promise<Entry | null> {
  const found = await getDoc(doc(db, kind, id));
  return found.exists() ? read(kind, found.id, found.data()) : null;
}

/** What someone sent in that is not shown to others yet. */
export async function loadWaiting(kind: Kind, uid: string): Promise<Entry[]> {
  const found = await getDocs(query(collection(db, kind), where('authorId', '==', uid), where('status', '==', 'PENDING')));
  return found.docs.map((d) => read(kind, d.id, d.data()));
}

const notify = (note: Omit<AppNotification, 'id' | 'read' | 'createdAt'>) =>
  addDoc(collection(db, 'notifications'), { ...note, read: false, createdAt: new Date().toISOString() }).then(() => undefined, () => undefined);

/** Whether the address is confirmed. Asks again first: people confirm it in another tab. */
export async function emailIsConfirmed(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  if (user.emailVerified) return true;
  await user.reload();
  if (!user.emailVerified) return false;
  // The database looks at the token, which still says "not confirmed".
  await user.getIdToken(true);
  return true;
}

export async function publish(kind: Kind, draft: Partial<Entry>, author: UserProfile, isOwner: boolean): Promise<Entry> {
  const id = newId();
  const { id: _id, kind: _kind, ...rest } = draft;
  const given = Object.fromEntries(Object.entries(rest).filter(([, value]) => value !== undefined && value !== '').map(([key, value]) => [key, typeof value === 'string' ? value.trim() : value]));
  const entry = {
    ...given,
    title: draft.title!.trim(),
    text: draft.text?.trim() || '',
    authorId: author.uid,
    authorName: author.name,
    authorUniversity: author.university || '',
    authorDepartment: author.department || '',
    authorYear: (author.profileType === 'Alumni' && author.graduationYear) || '',
    status: WAITS(kind) && !isOwner ? 'PENDING' : 'PUBLISHED',
    createdAt: new Date().toISOString(),
    people: kind === 'events' ? [author.uid] : [],
    answeredBy: [],
    closed: false,
  };
  await setDoc(doc(db, kind, id), entry);
  if (entry.status === 'PENDING') {
    await notify({ recipientId: 'ADMIN', title: `A new ${NAMES[kind]} is waiting`, message: `${author.name} sent in "${entry.title.slice(0, 120)}". Open Community in the admin panel.`, type: 'SYSTEM', actionUrl: '/admin' });
  }
  return read(kind, id, entry);
}

export const setMine = (entry: Entry, uid: string, on: boolean) => updateDoc(doc(db, entry.kind, entry.id), { people: on ? arrayUnion(uid) : arrayRemove(uid) });
export const closeEntry = (entry: Entry, closed: boolean) => updateDoc(doc(db, entry.kind, entry.id), { closed });

export async function loadAnswers(entry: Entry): Promise<Answer[]> {
  const found = await getDocs(query(collection(db, entry.kind, entry.id, 'answers'), limit(200)));
  return found.docs.map((d) => ({ ...(d.data() as Answer), id: d.id })).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function addAnswer(entry: Entry, text: string, author: UserProfile): Promise<Answer> {
  const answer = {
    authorId: author.uid, authorName: author.name, authorUniversity: author.university || '',
    authorYear: (author.profileType === 'Alumni' && author.graduationYear) || '', text: text.trim(), createdAt: new Date().toISOString(),
  };
  const id = newId();
  const batch = writeBatch(db);
  batch.set(doc(db, entry.kind, entry.id, 'answers', id), answer);
  if (!entry.answeredBy.includes(author.uid)) batch.update(doc(db, entry.kind, entry.id), { answeredBy: arrayUnion(author.uid) });
  await batch.commit();
  if (entry.authorId !== author.uid) {
    await notify({ recipientId: entry.authorId, title: `${author.name.slice(0, 80)} wrote to you`, message: `About "${entry.title.slice(0, 120)}": ${text.trim().slice(0, 200)}`, type: 'CONNECTION', actionUrl: `/${entry.kind}?id=${entry.id}` });
  }
  return { ...answer, id };
}

export const removeAnswer = (entry: Entry, answer: Answer) => deleteDoc(doc(db, entry.kind, entry.id, 'answers', answer.id));

export async function removeEntry(entry: Entry) {
  if (entry.kind !== 'jobs') {
    const answers = await getDocs(collection(db, entry.kind, entry.id, 'answers'));
    const batch = writeBatch(db);
    answers.docs.slice(0, 400).forEach((answer) => batch.delete(answer.ref));
    await batch.commit();
  }
  await deleteDoc(doc(db, entry.kind, entry.id));
}

export const report = (entry: Entry, uid: string, reason: string, answer?: Answer) =>
  setDoc(doc(db, 'reports', `${answer?.id || entry.id}_${uid}`), {
    kind: entry.kind, entryId: entry.id, answerId: answer?.id || '', title: (answer?.text || entry.title).slice(0, 200), reason: reason.trim().slice(0, 500), byId: uid, createdAt: new Date().toISOString(),
  });

/** Someone looks wrong: made-up details, or a name that is not theirs. */
export const reportPerson = (person: { id: string; name: string }, uid: string, reason: string) =>
  setDoc(doc(db, 'reports', `${person.id}_${uid}`), {
    kind: 'members', entryId: person.id, answerId: '', title: person.name.slice(0, 200), reason: reason.trim().slice(0, 500), byId: uid, createdAt: new Date().toISOString(),
  });

/* ---------- For administrators ---------- */

export interface Report { id: string; kind: Kind | 'members'; entryId: string; answerId: string; title: string; reason: string; byId: string; createdAt: string }
const KINDS: Kind[] = ['events', 'jobs', 'questions', 'memories'];

export async function loadForReview(): Promise<{ waiting: Entry[]; recent: Entry[]; reports: Report[] }> {
  const [waiting, recent, reports] = await Promise.all([
    Promise.all((['events', 'jobs'] as const).map(async (kind) => (await getDocs(query(collection(db, kind), where('status', '==', 'PENDING'), limit(50)))).docs.map((d) => read(kind, d.id, d.data())))),
    Promise.all(KINDS.map((kind) => loadEntries(kind, {}, 10))),
    getDocs(query(collection(db, 'reports'), limit(50))),
  ]);
  return {
    waiting: waiting.flat().sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    recent: recent.flat().sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    reports: reports.docs.map((d) => ({ ...(d.data() as Report), id: d.id })),
  };
}

export async function decide(entry: Entry, approve: boolean) {
  await updateDoc(doc(db, entry.kind, entry.id), { status: approve ? 'PUBLISHED' : 'HIDDEN' });
  await notify({
    recipientId: entry.authorId, type: 'SYSTEM', actionUrl: `/${entry.kind}${approve ? `?id=${entry.id}` : ''}`,
    title: approve ? `Your ${NAMES[entry.kind]} is online` : `Your ${NAMES[entry.kind]} was not put online`,
    message: approve ? `"${entry.title.slice(0, 120)}" can be seen by everyone now. Share it with your batch.` : `"${entry.title.slice(0, 120)}" does not fit here. Write to us if you think this is a mistake.`,
  });
}

export async function settleReport(item: Report, remove: boolean) {
  if (remove && item.kind !== 'members') {
    if (item.answerId) await deleteDoc(doc(db, item.kind, item.entryId, 'answers', item.answerId));
    else await removeEntry({ id: item.entryId, kind: item.kind } as Entry);
  }
  await deleteDoc(doc(db, 'reports', item.id));
}

/** Stories that members wrote for the news page. */
export const loadStories = async (): Promise<NewsArticle[]> =>
  (await getDocs(query(collection(db, 'news'), where('status', '==', 'PENDING_APPROVAL'), limit(50)))).docs.map((d) => ({ ...(d.data() as NewsArticle), id: d.id }));

export async function settleStory(story: NewsArticle, approve: boolean) {
  await updateDoc(doc(db, 'news', story.id), { status: approve ? 'PUBLISHED' : 'ARCHIVED', updatedAt: new Date().toISOString() });
  await notify({ recipientId: story.authorId, type: 'NEWS', actionUrl: '/news', title: approve ? 'Your story is online' : 'Your story was not put online', message: story.title.slice(0, 200) });
}
