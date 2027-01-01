import { addDoc, collection, doc, limitToLast, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import type { ConnectionRequest } from '../types';

export interface Message { id: string; senderId: string; text: string; at: Date }
export interface Friend { request: ConnectionRequest; id: string; name: string; photo?: string; alumniId?: string; about: string; lastAt: string; unread: boolean }

/** The other person of a connection, and whether they wrote something that was not opened yet. */
export function friendOf(request: ConnectionRequest, uid: string): Friend {
  const sent = request.senderId === uid;
  const side = sent ? 'recipient' : 'sender';
  const lastAt = request.lastAt || '';
  return {
    request, id: request[`${side}Id`], name: request[`${side}Name`] || 'Member', photo: request[`${side}PhotoUrl`], alumniId: request[`${side}AlumniId`],
    about: [request[`${side}JobRole`], request[`${side}University`]].filter(Boolean).join(', '),
    lastAt: lastAt || request.respondedAt || request.updatedAt || '',
    unread: Boolean(lastAt && request.lastBy !== uid && lastAt > (request.seenAt?.[uid] || '')),
  };
}

/** Everyone someone can write to, the latest conversation first. */
export const friendsOf = (requests: ConnectionRequest[], uid: string): Friend[] =>
  requests
    // The owner's account receives all requests for administration; only their own belong here.
    .filter((request) => request.status === 'ACCEPTED' && (request.senderId === uid || request.recipientId === uid))
    .map((request) => friendOf(request, uid))
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt));

export const unreadCount = (requests: ConnectionRequest[], uid?: string) => (uid ? friendsOf(requests, uid).filter((friend) => friend.unread).length : 0);

export function listen(requestId: string, size: number, show: (messages: Message[]) => void, fail: () => void) {
  return onSnapshot(
    query(collection(db, 'connectionRequests', requestId, 'messages'), orderBy('createdAt'), limitToLast(size)),
    (found) => show(found.docs.map((d) => ({ id: d.id, senderId: d.data().senderId, text: d.data().text, at: d.data({ serverTimestamps: 'estimate' }).createdAt?.toDate?.() || new Date() }))),
    fail
  );
}

export async function sendMessage(friend: Friend, uid: string, myName: string, text: string) {
  const { request } = friend;
  const now = new Date().toISOString();
  await addDoc(collection(db, 'connectionRequests', request.id, 'messages'), { senderId: uid, text: text.trim(), createdAt: serverTimestamp() });
  await updateDoc(doc(db, 'connectionRequests', request.id), { lastAt: now, lastBy: uid });
  // One notification is enough until they have looked.
  const theyKnow = request.lastBy === uid && (request.lastAt || '') > (request.seenAt?.[friend.id] || '');
  if (!theyKnow) {
    await addDoc(collection(db, 'notifications'), {
      recipientId: friend.id, title: `${myName.slice(0, 80)} sent you a message`, message: 'Open it to read and answer.', type: 'CONNECTION', read: false, actionUrl: `/messages?with=${request.id}`, createdAt: now,
    }).catch(() => undefined);
  }
}

export const markSeen = (request: ConnectionRequest, uid: string) => updateDoc(doc(db, 'connectionRequests', request.id), { [`seenAt.${uid}`]: new Date().toISOString() });
