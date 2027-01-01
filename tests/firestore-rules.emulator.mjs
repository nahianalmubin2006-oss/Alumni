// Runs the real Firestore rules in Google's emulator: npm run test:rules
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { after, before, beforeEach } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

const OWNER = 'nahianalmubin2006@gmail.com';
let env;
const as = (uid, email = `${uid}@example.com`, email_verified = true) => env.authenticatedContext(uid, { email, email_verified }).firestore();
const visitor = () => env.unauthenticatedContext().firestore();
const seed = (write) => env.withSecurityRulesDisabled((context) => write(context.firestore()));

const user = (uid, extra = {}) => ({
  id: uid, uid, email: `${uid}@example.com`, name: 'Rahim', role: 'ALUMNI', status: 'APPROVED', profileType: 'Alumni',
  university: 'University of Dhaka', department: 'Physics', graduationYear: '2015', isVerifiedAlumni: false,
  createdAt: '2026-01-01', updatedAt: '2026-01-01', ...extra,
});
const row = (uid, extra = {}) => ({
  id: uid, userId: uid, name: 'Rahim', university: 'University of Dhaka', department: 'Physics', batch: '2015',
  graduationYear: '2015', isVerified: false, status: 'APPROVED', createdAt: '2026-01-01', updatedAt: '2026-01-01', ...extra,
});

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-alumnisphere',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: Number(process.env.FIRESTORE_PORT || 8080) },
  });
});
beforeEach(() => env.clearFirestore());
after(() => env.cleanup());

test('sign-up works, but nobody can give themselves a role, a badge or another email', async () => {
  const db = as('a');
  const put = (extra) => setDoc(doc(db, 'users', 'a'), user('a', extra));
  await assertFails(put({ role: 'SUPER_ADMIN', profileType: 'Admin' }));
  await assertFails(put({ role: 'UNIVERSITY_ADMIN' }));
  await assertFails(put({ isVerifiedAlumni: true }));
  await assertFails(put({ email: 'someone@else.com' }));
  await assertFails(put({ assignedUniversity: 'BUET' }));
  await assertFails(put({ linkedin: 'javascript:alert(1)' }));
  await assertFails(setDoc(doc(db, 'users', 'b'), user('b')));
  await assertSucceeds(put({}));
  await assertSucceeds(setDoc(doc(db, 'alumni', 'a'), row('a')));
});

test('an owner address gives nothing until the email is confirmed', async () => {
  const profile = user('x', { email: OWNER, role: 'SUPER_ADMIN', profileType: 'Admin' });
  await assertFails(setDoc(doc(as('x', OWNER, false), 'users', 'x'), profile));
  await assertSucceeds(setDoc(doc(as('x', OWNER, true), 'users', 'x'), profile));
});

test('private accounts are private and public rows carry no contact details', async () => {
  await seed(async (db) => { await setDoc(doc(db, 'users', 'a'), user('a')); });
  await assertFails(getDoc(doc(as('b'), 'users', 'a')));
  await assertFails(getDocs(collection(as('b'), 'users')));
  await assertFails(getDocs(collection(visitor(), 'students')));
  await assertSucceeds(getDocs(collection(as('b'), 'students')));
  await assertSucceeds(getDocs(collection(visitor(), 'alumni')));
  await assertFails(setDoc(doc(as('a'), 'alumni', 'a'), row('a', { email: 'a@example.com' })));
  await assertFails(setDoc(doc(as('a'), 'alumni', 'a'), row('a', { studentId: '123' })));
});

test('an older row loses its email when the owner next saves', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'users', 'a'), user('a'));
    await setDoc(doc(db, 'alumni', 'old'), row('a', { id: 'old', email: 'a@example.com', studentId: '9' }));
  });
  const db = as('a');
  await assertSucceeds(getDocs(query(collection(db, 'alumni'), where('userId', '==', 'a'))));
  await assertFails(updateDoc(doc(db, 'alumni', 'old'), { bio: 'Hi' }));
  await assertSucceeds(updateDoc(doc(db, 'alumni', 'old'), { bio: 'Hi', email: deleteField(), studentId: deleteField() }));
});

test('the verified badge cannot be taken, and is lost when the checked facts change', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'users', 'a'), user('a'));
    await setDoc(doc(db, 'alumni', 'a'), row('a'));
    await setDoc(doc(db, 'users', 'v'), user('v', { isVerifiedAlumni: true }));
    await setDoc(doc(db, 'alumni', 'v'), row('v', { isVerified: true }));
  });
  await assertFails(updateDoc(doc(as('a'), 'users', 'a'), { isVerifiedAlumni: true }));
  await assertFails(updateDoc(doc(as('a'), 'alumni', 'a'), { isVerified: true }));
  const db = as('v');
  await assertSucceeds(updateDoc(doc(db, 'users', 'v'), { bio: 'Teacher' }));
  await assertFails(updateDoc(doc(db, 'users', 'v'), { university: 'BUET' }));
  await assertFails(updateDoc(doc(db, 'alumni', 'v'), { name: 'Somebody Famous' }));
  // Hiding the profile and coming back keeps the badge for the same facts only.
  await assertSucceeds(deleteDoc(doc(db, 'alumni', 'v')));
  await assertFails(setDoc(doc(db, 'alumni', 'v'), row('v', { isVerified: true, university: 'BUET' })));
  await assertSucceeds(setDoc(doc(db, 'alumni', 'v'), row('v', { isVerified: true })));
  await assertSucceeds(updateDoc(doc(db, 'users', 'v'), { university: 'BUET', isVerifiedAlumni: false }));
});

test('suspended members cannot write or undo the suspension', async () => {
  await seed(async (db) => { await setDoc(doc(db, 'users', 's'), user('s', { status: 'SUSPENDED' })); });
  const db = as('s');
  await assertFails(updateDoc(doc(db, 'users', 's'), { status: 'APPROVED' }));
  await assertFails(updateDoc(doc(db, 'users', 's'), { bio: 'x' }));
  await assertFails(setDoc(doc(db, 'alumni', 's'), row('s')));
  await assertFails(addDoc(collection(db, 'posts'), post('s')));
});

const post = (uid, extra = {}) => ({
  userId: uid, authorName: 'Rahim', authorRole: 'ALUMNI', authorUniversity: '', authorDepartment: '', authorPhotoUrl: '',
  content: 'Hello', imageUrl: '', createdAt: '2026-01-01', reactions: { like: [], love: [], scholar: [], insightful: [], celebrate: [] }, ...extra,
});
const connection = (extra = {}) => ({
  id: 'c', senderId: 'a', senderName: 'Rahim', senderEmail: 'a@example.com', senderRole: 'ALUMNI', recipientId: 'b',
  recipientName: 'Karim', status: 'PENDING', message: 'Hi', createdAt: '1', updatedAt: '1', ...extra,
});

test('nobody can write in someone else’s name', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'users', 'a'), user('a'));
    await setDoc(doc(db, 'users', 'b'), user('b'));
  });
  const db = as('a');
  await assertFails(addDoc(collection(db, 'posts'), post('b')));
  await assertFails(addDoc(collection(db, 'posts'), post('a', { authorName: 'Vice Chancellor' })));
  await assertFails(addDoc(collection(db, 'posts'), post('a', { authorRole: 'SUPER_ADMIN' })));
  await assertFails(addDoc(collection(db, 'posts'), post('a', { authorEmail: 'a@example.com' })));
  await assertSucceeds(addDoc(collection(db, 'posts'), post('a')));
  await assertFails(setDoc(doc(db, 'connectionRequests', 'c'), connection({ senderName: 'Site Admin' })));
  await assertSucceeds(setDoc(doc(db, 'connectionRequests', 'c'), connection()));
  await assertFails(updateDoc(doc(db, 'connectionRequests', 'c'), { status: 'ACCEPTED', updatedAt: '2' }));
  await assertFails(getDoc(doc(as('z'), 'connectionRequests', 'c')));
  await assertSucceeds(updateDoc(doc(as('b'), 'connectionRequests', 'c'), { status: 'ACCEPTED', updatedAt: '2', respondedAt: '2' }));
});

test('notifications cannot link outside the site', async () => {
  await seed(async (db) => { await setDoc(doc(db, 'users', 'a'), user('a')); });
  const send = (actionUrl) => addDoc(collection(as('a'), 'notifications'), {
    recipientId: 'b', title: 'Hi', message: 'Hi', type: 'CONNECTION', read: false, actionUrl, createdAt: '1',
  });
  await assertFails(send('https://evil.example'));
  await assertFails(send('//evil'));
  await assertSucceeds(send('network'));
  await assertSucceeds(send('/admin'));
});

test('an approved story can no longer be rewritten by its author', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'users', 'a'), user('a'));
    await setDoc(doc(db, 'news', 'live'), { authorId: 'a', title: 'Old', status: 'PUBLISHED', isPermanent: false });
    await setDoc(doc(db, 'news', 'draft'), { authorId: 'a', title: 'Old', status: 'PENDING_APPROVAL', isPermanent: false });
  });
  await assertFails(updateDoc(doc(as('a'), 'news', 'live'), { title: 'New' }));
  await assertSucceeds(updateDoc(doc(as('a'), 'news', 'draft'), { title: 'New' }));
  await assertFails(addDoc(collection(as('a'), 'news'), { authorId: 'a', title: 'X', status: 'PUBLISHED' }));
});

test('the owner can manage members, close sign-up, and nobody else can', async () => {
  await seed(async (db) => {
    await setDoc(doc(db, 'users', 'a'), user('a'));
    await setDoc(doc(db, 'alumni', 'a'), row('a'));
  });
  const owner = as('own', OWNER);
  await assertSucceeds(getDocs(collection(owner, 'users')));
  await assertSucceeds(updateDoc(doc(owner, 'users', 'a'), { status: 'SUSPENDED' }));
  await assertSucceeds(updateDoc(doc(owner, 'alumni', 'a'), { isVerified: true }));
  await assertFails(setDoc(doc(as('a'), 'platformSettings', 'global-settings'), { allowRegistrations: false }));
  await assertSucceeds(setDoc(doc(owner, 'platformSettings', 'global-settings'), { allowRegistrations: false }));
  await assertFails(setDoc(doc(as('n'), 'users', 'n'), user('n')));
  assert.ok(true);
});

const idAt = (time) => `${9999999999999 - time}-abcdefgh`;
const entry = (uid, extra = {}) => ({
  authorId: uid, authorName: 'Rahim', authorUniversity: 'University of Dhaka', authorDepartment: 'Physics', authorYear: '2015',
  status: 'PUBLISHED', title: 'How did you prepare?', text: '', createdAt: '2027-01-01', people: [], answeredBy: [], closed: false, ...extra,
});
const event = (uid, extra = {}) => entry(uid, { status: 'PENDING', title: 'Reunion', startsAt: '2030-02-14T18:00', place: 'TSC', people: [uid], ...extra });
const job = (uid, extra = {}) => entry(uid, { status: 'PENDING', title: 'Engineer', company: 'BRAC', ...extra });

test('events and jobs wait for an administrator', async () => {
  await seed(async (db) => { await setDoc(doc(db, 'users', 'a'), user('a')); await setDoc(doc(db, 'users', 'b'), user('b')); });
  const id = idAt(Date.now());
  const db = as('a');
  await assertFails(setDoc(doc(db, 'events', id), event('a', { status: 'PUBLISHED' })));
  await assertFails(setDoc(doc(db, 'jobs', id), job('a', { status: 'PUBLISHED' })));
  await assertFails(setDoc(doc(db, 'jobs', id), job('a', { link: 'javascript:alert(1)' })));
  await assertFails(setDoc(doc(db, 'events', idAt(Date.now() + 9e9)), event('a')));
  await assertFails(setDoc(doc(db, 'events', id), event('b')));
  await assertFails(setDoc(doc(db, 'events', id), event('a', { people: ['a', 'b'] })));
  await assertFails(setDoc(doc(as('a', 'a@example.com', false), 'events', id), event('a')));
  await assertSucceeds(setDoc(doc(db, 'events', id), event('a')));
  await assertSucceeds(setDoc(doc(db, 'jobs', id), job('a')));
  await assertFails(getDoc(doc(visitor(), 'events', id)));
  await assertSucceeds(getDoc(doc(db, 'events', id)));
  await assertFails(updateDoc(doc(db, 'events', id), { status: 'PUBLISHED' }));
  await assertFails(updateDoc(doc(as('b'), 'events', id), { people: ['a', 'b'] }));
  await assertSucceeds(updateDoc(doc(as('x', OWNER), 'events', id), { status: 'PUBLISHED' }));
  await assertSucceeds(getDoc(doc(visitor(), 'events', id)));
  await assertSucceeds(getDocs(query(collection(visitor(), 'events'), where('status', '==', 'PUBLISHED'))));
  await assertFails(getDocs(collection(visitor(), 'events')));
});

test('members add and remove only themselves, and cannot rewrite what was approved', async () => {
  await seed(async (db) => {
    for (const uid of ['a', 'b', 's']) await setDoc(doc(db, 'users', uid), user(uid, uid === 's' ? { status: 'SUSPENDED' } : {}));
    await setDoc(doc(db, 'events', 'e'), event('a', { status: 'PUBLISHED' }));
  });
  const db = as('b');
  await assertSucceeds(updateDoc(doc(db, 'events', 'e'), { people: ['a', 'b'] }));
  await assertFails(updateDoc(doc(db, 'events', 'e'), { people: ['b'] }));
  await assertFails(updateDoc(doc(db, 'events', 'e'), { people: ['a', 'b', 'c'] }));
  await assertFails(updateDoc(doc(db, 'events', 'e'), { people: ['a', 'b', 'b'] }));
  await assertFails(updateDoc(doc(db, 'events', 'e'), { closed: true }));
  await assertFails(deleteDoc(doc(db, 'events', 'e')));
  await assertSucceeds(updateDoc(doc(db, 'events', 'e'), { people: ['a'] }));
  await assertFails(updateDoc(doc(as('s'), 'events', 'e'), { people: ['a', 's'] }));
  await assertFails(updateDoc(doc(as('a'), 'events', 'e'), { title: 'Send money' }));
  await assertSucceeds(updateDoc(doc(as('a'), 'events', 'e'), { closed: true }));
  await assertSucceeds(deleteDoc(doc(as('a'), 'events', 'e')));
});

test('questions and answers are signed, and only their writers or the asker can clear them', async () => {
  await seed(async (db) => { for (const uid of ['a', 'b', 'c']) await setDoc(doc(db, 'users', uid), user(uid)); });
  const id = idAt(Date.now());
  const answer = (uid, extra = {}) => ({ authorId: uid, authorName: 'Rahim', authorUniversity: 'University of Dhaka', authorYear: '2015', text: 'Start early.', createdAt: '1', ...extra });
  await assertFails(setDoc(doc(as('a'), 'questions', id), entry('a', { authorName: 'Vice Chancellor' })));
  await assertFails(setDoc(doc(as('a'), 'questions', id), entry('a', { authorUniversity: 'BUET' })));
  await assertSucceeds(setDoc(doc(as('a'), 'questions', id), entry('a', { topic: 'Jobs' })));
  await assertSucceeds(setDoc(doc(as('b'), 'questions', id, 'answers', 'x'), answer('b')));
  await assertFails(setDoc(doc(as('b'), 'questions', id, 'answers', 'y'), answer('a')));
  await assertFails(setDoc(doc(as('b'), 'questions', 'missing', 'answers', 'y'), answer('b')));
  await assertFails(setDoc(doc(as('b'), 'jobs', id, 'answers', 'y'), answer('b')));
  await assertSucceeds(updateDoc(doc(as('b'), 'questions', id), { answeredBy: ['b'] }));
  await assertSucceeds(getDocs(collection(visitor(), 'questions', id, 'answers')));
  await assertFails(updateDoc(doc(as('b'), 'questions', id, 'answers', 'x'), { text: 'Changed' }));
  await assertFails(deleteDoc(doc(as('c'), 'questions', id, 'answers', 'x')));
  await assertSucceeds(deleteDoc(doc(as('a'), 'questions', id, 'answers', 'x')));
});

test('memories stay among members, and hold only a small photo', async () => {
  await seed(async (db) => { for (const uid of ['a', 'b']) await setDoc(doc(db, 'users', uid), user(uid)); });
  const id = idAt(Date.now());
  const db = as('a');
  await assertFails(setDoc(doc(db, 'memories', id), entry('a', { imageUrl: 'https://tracker.example/x.jpg' })));
  await assertFails(setDoc(doc(db, 'memories', id), entry('a', { imageUrl: `data:image/jpeg;base64,${'A'.repeat(700001)}` })));
  await assertFails(setDoc(doc(db, 'memories', id), entry('a', { authorDepartment: 'Law' })));
  await assertSucceeds(setDoc(doc(db, 'memories', id), entry('a', { year: '2009', imageUrl: 'data:image/jpeg;base64,AAAA' })));
  await assertFails(getDoc(doc(visitor(), 'memories', id)));
  await assertFails(getDocs(query(collection(visitor(), 'memories'), where('status', '==', 'PUBLISHED'))));
  await assertSucceeds(getDocs(query(collection(as('b'), 'memories'), where('status', '==', 'PUBLISHED'), where('authorUniversity', '==', 'University of Dhaka'))));
});

test('a report reaches only the owner of the site', async () => {
  await seed(async (db) => { await setDoc(doc(db, 'users', 'a'), user('a')); });
  const note = { kind: 'jobs', entryId: 'e', answerId: '', title: 'Engineer', reason: 'Asks for money', byId: 'a', createdAt: '1' };
  await assertSucceeds(setDoc(doc(as('a'), 'reports', 'e_a'), note));
  await assertFails(setDoc(doc(as('a'), 'reports', 'e_b'), { ...note, byId: 'b' }));
  await assertFails(getDoc(doc(as('a'), 'reports', 'e_a')));
  await assertSucceeds(getDocs(collection(as('x', OWNER), 'reports')));
});

test('messages are for the two people of an accepted connection, not for anyone else', async () => {
  await seed(async (db) => {
    for (const uid of ['a', 'b', 'c']) await setDoc(doc(db, 'users', uid), user(uid));
    await setDoc(doc(db, 'connectionRequests', 'yes'), connection({ status: 'ACCEPTED' }));
    await setDoc(doc(db, 'connectionRequests', 'not-yet'), connection());
  });
  const say = (who, where, extra = {}) => addDoc(collection(as(who), 'connectionRequests', where, 'messages'), { senderId: who, text: 'Hello', createdAt: serverTimestamp(), ...extra });
  await assertSucceeds(say('a', 'yes'));
  await assertSucceeds(say('b', 'yes'));
  await assertFails(say('c', 'yes'));
  await assertFails(say('a', 'not-yet'));
  await assertFails(say('a', 'yes', { senderId: 'b' }));
  await assertFails(say('a', 'yes', { createdAt: 'yesterday' }));
  await assertFails(say('a', 'yes', { text: 'x'.repeat(2001) }));
  await assertSucceeds(getDocs(collection(as('b'), 'connectionRequests', 'yes', 'messages')));
  await assertFails(getDocs(collection(as('c'), 'connectionRequests', 'yes', 'messages')));
  await assertFails(getDocs(collection(as('x', OWNER), 'connectionRequests', 'yes', 'messages')));
  const note = (who, change) => updateDoc(doc(as(who), 'connectionRequests', 'yes'), change);
  await assertSucceeds(note('a', { lastAt: '2', lastBy: 'a' }));
  await assertFails(note('a', { lastAt: '3', lastBy: 'b' }));
  await assertSucceeds(note('b', { 'seenAt.b': '3' }));
  await assertFails(note('b', { 'seenAt.a': '3' }));
  await assertFails(note('c', { lastAt: '4', lastBy: 'c' }));
  await assertFails(note('b', { message: 'changed' }));
});
