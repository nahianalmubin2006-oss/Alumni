// Runs the real Firestore rules in Google's emulator: npm run test:rules
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { after, before, beforeEach } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';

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
