// Who may do what in the admin panel, against the real Firestore rules: npm run test:rules
import { readFileSync } from 'node:fs';
import test, { after, before, beforeEach } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { seatId, universityDocId, departmentDocId } from '../src/admin/powers.ts';

const OWNER = 'nahianalmubin2006@gmail.com';
const DU = 'University of Dhaka';
const BUET = 'Bangladesh University of Engineering & Technology';
const now = () => Math.floor(Date.now() / 1000);
let env;
const as = (uid, { email = `${uid}@example.com`, verified = true, signedIn = now() } = {}) =>
  env.authenticatedContext(uid, { email, email_verified: verified, auth_time: signedIn }).firestore();
const owner = (extra) => as('own', { email: OWNER, ...extra });
const seed = (write) => env.withSecurityRulesDisabled((context) => write(context.firestore()));
const put = (path, data) => seed((db) => setDoc(doc(db, path), data));

const user = (uid, extra = {}) => ({
  id: uid, uid, email: `${uid}@example.com`, name: `Name ${uid}`, role: 'ALUMNI', status: 'APPROVED', profileType: 'Alumni',
  university: DU, department: 'Physics', graduationYear: '2015', isVerifiedAlumni: false, createdAt: '2026-01-01', updatedAt: '2026-01-01', ...extra,
});
const row = (uid, extra = {}) => ({
  id: uid, userId: uid, name: `Name ${uid}`, university: DU, department: 'Physics', batch: '2015', graduationYear: '2015',
  isVerified: false, status: 'APPROVED', createdAt: '2026-01-01', updatedAt: '2026-01-01', ...extra,
});
const ALL = { members: true, claims: true, community: true, content: true, admins: true };
const admin = (uid, role, extra = {}) => ({
  userId: uid, name: `Name ${uid}`, email: `${uid}@example.com`, role, university: '', department: '', can: {}, addedBy: 'own', createdAt: '2026-01-01', updatedAt: '2026-01-01', ...extra,
});
const seat = (uid, university, department, extra = {}) => ({ userId: uid, name: `Name ${uid}`, university, department, open: false, updatedAt: '2026-01-01', ...extra });

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-admins',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: Number(process.env.FIRESTORE_PORT || 8080) },
  });
});
beforeEach(async () => {
  await env.clearFirestore();
  await seed(async (db) => {
    await Promise.all(['co', 'co2', 'uni', 'dep', 'a', 'b'].map((uid) => setDoc(doc(db, 'users', uid), user(uid))));
    await Promise.all(['a', 'b'].map((uid) => setDoc(doc(db, 'alumni', uid), row(uid))));
    await setDoc(doc(db, 'users', 'own'), user('own', { email: OWNER, role: 'SUPER_ADMIN', profileType: 'Admin' }));
    await setDoc(doc(db, 'admins', 'co'), admin('co', 'CO_ADMIN', { can: ALL }));
    await setDoc(doc(db, 'admins', 'co2'), admin('co2', 'CO_ADMIN', { can: {} }));
    await setDoc(doc(db, 'admins', 'uni'), admin('uni', 'UNIVERSITY_ADMIN', { university: DU }));
    await setDoc(doc(db, 'admins', 'dep'), admin('dep', 'DEPARTMENT_ADMIN', { university: DU, department: 'Physics' }));
    await setDoc(doc(db, 'departmentSeats', seatId(DU, 'Physics')), seat('dep', DU, 'Physics'));
  });
});
after(() => env.cleanup());

const appoint = (db, uid, role, university = '', department = '', by = 'own') => {
  const batch = writeBatch(db);
  batch.set(doc(db, 'admins', uid), admin(uid, role, { university, department, addedBy: by, can: role === 'CO_ADMIN' ? { members: true } : {} }));
  if (role === 'DEPARTMENT_ADMIN') batch.set(doc(db, 'departmentSeats', seatId(university, department)), seat(uid, university, department));
  return batch.commit();
};

test('the owner appoints all three kinds, a co-admin only the two below', async () => {
  await assertSucceeds(appoint(owner(), 'a', 'CO_ADMIN'));
  await assertFails(appoint(as('co'), 'b', 'CO_ADMIN', '', '', 'co'));
  await assertSucceeds(appoint(as('co'), 'b', 'DEPARTMENT_ADMIN', BUET, 'Civil Engineering', 'co'));
  for (const who of ['co2', 'uni', 'dep', 'b']) await assertFails(appoint(as(who), who === 'b' ? 'co2' : 'b', 'UNIVERSITY_ADMIN', DU, '', who));
});

test('nobody makes themselves an administrator or gets more than they were given', async () => {
  await assertFails(appoint(as('a'), 'a', 'CO_ADMIN', '', '', 'a'));
  await assertFails(updateDoc(doc(as('co2'), 'admins', 'co2'), { can: ALL }));
  await assertFails(updateDoc(doc(as('co'), 'admins', 'co2'), { can: ALL }));
  await assertFails(updateDoc(doc(as('dep'), 'admins', 'dep'), { department: 'Mathematics' }));
  await assertFails(updateDoc(doc(as('uni'), 'admins', 'uni'), { university: BUET }));
  await assertFails(updateDoc(doc(as('a'), 'users', 'a'), { role: 'UNIVERSITY_ADMIN' }));
  await assertSucceeds(updateDoc(doc(owner(), 'admins', 'co2'), { can: { community: true }, updatedAt: 'x' }));
  await assertFails(updateDoc(doc(owner(), 'admins', 'co2'), { can: { everything: true } }));
});

test('appointing needs a sign-in from the last half hour and a confirmed address', async () => {
  await assertFails(appoint(owner({ signedIn: now() - 7200 }), 'a', 'CO_ADMIN'));
  await assertFails(appoint(owner({ verified: false }), 'a', 'CO_ADMIN'));
  await assertFails(getDocs(collection(as('co', { verified: false }), 'users')));
  await assertFails(getDocs(collection(as('co', { email: 'other@example.com' }), 'users')));
});

test('one department has one admin, and both pages are always written together', async () => {
  await assertFails(appoint(owner(), 'a', 'DEPARTMENT_ADMIN', DU, 'Physics'));
  await assertFails(setDoc(doc(owner(), 'admins', 'a'), admin('a', 'DEPARTMENT_ADMIN', { university: DU, department: 'Law' })));
  await assertFails(setDoc(doc(owner(), 'departmentSeats', seatId(DU, 'Law')), seat('a', DU, 'Law')));
  await assertFails(deleteDoc(doc(owner(), 'admins', 'dep')));
  const db = as('co');
  const batch = writeBatch(db);
  batch.delete(doc(db, 'admins', 'dep'));
  batch.delete(doc(db, 'departmentSeats', seatId(DU, 'Physics')));
  await assertSucceeds(batch.commit());
  await assertFails(deleteDoc(doc(as('co'), 'admins', 'co2')));
  await assertSucceeds(deleteDoc(doc(owner(), 'admins', 'co2')));
});

test('accounts can be closed and opened, without touching what people wrote', async () => {
  const ban = (db, uid) => updateDoc(doc(db, 'users', uid), { status: 'SUSPENDED', banReason: 'False details', bannedAt: 'x', bannedBy: 'x', updatedAt: 'x' });
  await assertSucceeds(ban(as('co'), 'a'));
  await assertFails(ban(as('co2'), 'b'));
  await assertFails(ban(as('uni'), 'b'));
  await assertFails(ban(as('co'), 'own'));
  await assertFails(ban(as('co'), 'co2'));
  await assertFails(ban(as('co'), 'co'));
  await assertFails(ban(as('co'), 'dep'));
  for (const db of [owner(), as('co')]) {
    await assertFails(updateDoc(doc(db, 'users', 'b'), { bio: 'Written by someone else' }));
    await assertFails(updateDoc(doc(db, 'users', 'b'), { email: 'new@example.com' }));
    await assertFails(updateDoc(doc(db, 'alumni', 'b'), { jobRole: 'Changed' }));
  }
  await assertFails(updateDoc(doc(as('a'), 'users', 'a'), { status: 'APPROVED' }));
  await assertFails(updateDoc(doc(as('a'), 'alumni', 'a'), { bio: 'still here' }));
  await assertSucceeds(updateDoc(doc(as('co'), 'users', 'a'), { status: 'APPROVED' }));
});

test('a closed account loses its powers at once', async () => {
  await put('users/co', user('co', { status: 'SUSPENDED' }));
  await assertFails(getDocs(collection(as('co'), 'users')));
  await assertFails(appoint(as('co'), 'b', 'UNIVERSITY_ADMIN', DU, '', 'co'));
});

test('no administrator reads requests and messages between two people', async () => {
  await put('connectionRequests/c', { senderId: 'a', recipientId: 'b', status: 'ACCEPTED', message: 'hi' });
  await put('connectionRequests/c/messages/m', { senderId: 'a', text: 'hi' });
  await put('mentorshipRequests/m', { studentId: 'a', mentorId: 'b', status: 'PENDING', message: 'hi' });
  for (const db of [owner(), as('co'), as('uni')]) {
    for (const path of ['connectionRequests/c', 'connectionRequests/c/messages/m', 'mentorshipRequests/m']) await assertFails(getDoc(doc(db, path)));
  }
  await assertSucceeds(getDoc(doc(as('a'), 'connectionRequests/c')));
  await assertSucceeds(getDoc(doc(as('b'), 'mentorshipRequests/m')));
});

test('a university admin stays on their campus, and out of a department that has its own admin', async () => {
  const db = as('uni');
  const page = (name, extra = {}) => ({ id: universityDocId(name), name, overview: 'Old', updatedAt: 'x', ...extra });
  await assertSucceeds(setDoc(doc(db, 'universities', universityDocId(DU)), page(DU)));
  await assertSucceeds(updateDoc(doc(db, 'universities', universityDocId(DU)), { overview: 'New' }));
  await assertFails(setDoc(doc(db, 'universities', universityDocId(BUET)), page(BUET)));
  await assertFails(setDoc(doc(db, 'universities', universityDocId(BUET)), page(DU)));
  await assertFails(updateDoc(doc(db, 'universities', universityDocId(DU)), { website: 'javascript:alert(1)' }));
  const dept = (university, name) => ({ id: departmentDocId(university, name), university, name, description: 'Text', updatedAt: 'x' });
  const write = (who, university, name) => setDoc(doc(who, 'departments', departmentDocId(university, name)), dept(university, name));
  await assertSucceeds(write(db, DU, 'Law'));
  await assertFails(write(db, DU, 'Physics'));
  await assertFails(setDoc(doc(db, 'departments', 'another-place'), dept(DU, 'Physics')));
  await assertFails(write(db, BUET, 'Law'));
  await assertSucceeds(updateDoc(doc(as('dep'), 'departmentSeats', seatId(DU, 'Physics')), { open: true, updatedAt: 'x' }));
  await assertSucceeds(write(db, DU, 'Physics'));
  await assertFails(updateDoc(doc(db, 'departmentSeats', seatId(DU, 'Physics')), { open: true }));
});

test('a proposal needs the yes of the department’s admin', async () => {
  const proposal = { university: DU, department: 'Physics', changes: { description: 'Better' }, note: '', byId: 'uni', byName: 'Name uni', status: 'PENDING', createdAt: 'x' };
  await assertSucceeds(setDoc(doc(as('uni'), 'departmentEdits', 'p'), proposal));
  await assertFails(setDoc(doc(as('uni'), 'departmentEdits', 'q'), { ...proposal, university: BUET }));
  await assertFails(setDoc(doc(as('uni'), 'departmentEdits', 'q'), { ...proposal, changes: { name: 'X' } }));
  await assertFails(updateDoc(doc(as('uni'), 'departmentEdits', 'p'), { status: 'ACCEPTED' }));
  await assertSucceeds(getDocs(query(collection(as('dep'), 'departmentEdits'), where('university', '==', DU), where('department', '==', 'Physics'))));
  await assertSucceeds(updateDoc(doc(as('dep'), 'departmentEdits', 'p'), { status: 'ACCEPTED' }));
});

test('a department admin works in that department only', async () => {
  const db = as('dep');
  const write = (university, name) => setDoc(doc(db, 'departments', departmentDocId(university, name)), { id: departmentDocId(university, name), university, name, description: 'Text', updatedAt: 'x' });
  await assertSucceeds(write(DU, 'Physics'));
  await assertFails(write(DU, 'Law'));
  await assertFails(write(BUET, 'Physics'));
  await assertFails(setDoc(doc(db, 'universities', universityDocId(DU)), { id: 'x', name: DU }));
  await put('alumni/ducse-1', row('ducse-1', { userId: '' }));
  await put('alumni/ducse-2', row('ducse-2', { userId: '', department: 'Law' }));
  await assertSucceeds(updateDoc(doc(db, 'alumni', 'ducse-1'), { jobRole: 'Teacher' }));
  await assertFails(updateDoc(doc(db, 'alumni', 'ducse-2'), { jobRole: 'Teacher' }));
  await assertFails(updateDoc(doc(db, 'alumni', 'ducse-1'), { userId: 'dep' }));
  await assertFails(updateDoc(doc(db, 'alumni', 'a'), { jobRole: 'Teacher' }));
  await assertSucceeds(setDoc(doc(db, 'alumni', 'rec-1a'), row('rec-1a', { userId: '' })));
  await assertFails(setDoc(doc(db, 'alumni', 'zzz'), row('zzz', { userId: '' })));
  await assertFails(getDocs(collection(db, 'users')));
});

test('“&” and “and” are the same department', async () => {
  await put('admins/dep', admin('dep', 'DEPARTMENT_ADMIN', { university: BUET, department: 'Law & Justice' }));
  const name = 'Law and Justice';
  const other = BUET.replace('&', 'and');
  await assertSucceeds(setDoc(doc(as('dep'), 'departments', departmentDocId(other, name)), { id: departmentDocId(other, name), university: other, name, updatedAt: 'x' }));
  await assertSucceeds(getDocs(query(collection(as('dep'), 'changeRequests'), where('university', '==', other), where('department', '==', name))));
});

const claim = (extra = {}) => ({
  requesterId: 'a', requesterName: 'Name a', requesterEmail: 'a@example.com', targetAlumniId: 'ducse-9', targetName: 'Kazi Hoque', university: DU, department: 'Physics',
  graduationYear: '1998', proofUrl: '', contact: '', notes: 'I am this person, see my office page.', status: 'PENDING', createdAt: 'x', updatedAt: 'x', ...extra,
});
const handOver = (db, by, claimId = 'a_ducse-9', changes = {}) => {
  const batch = writeBatch(db);
  batch.update(doc(db, 'profileClaims', claimId), { status: 'APPROVED', reviewedBy: by, reviewerComment: '', updatedAt: 'x' });
  batch.set(doc(db, 'alumni', 'ducse-9'), { ...row('ducse-9', { userId: 'a', name: 'Kazi Hoque', isVerified: true }), claimId });
  batch.update(doc(db, 'users', 'a'), { claimId, name: 'Kazi Hoque', profileType: 'Alumni', role: 'ALUMNI', isVerifiedAlumni: true, updatedAt: 'x', ...changes });
  batch.delete(doc(db, 'alumni', 'a'));
  return batch.commit();
};

test('someone can ask for a profile that exists only in the site itself, and receive it', async () => {
  const ask = (who, id, extra) => setDoc(doc(as(who), 'profileClaims', id), claim(extra));
  await assertFails(ask('b', 'b_ducse-9', {}));
  await assertFails(ask('a', 'a_ducse-9', { notes: 'me' }));
  await assertFails(ask('a', 'a_ducse-9', { status: 'APPROVED' }));
  await assertFails(ask('a', 'a_b', { targetAlumniId: 'b' }));
  await assertSucceeds(ask('a', 'a_ducse-9', {}));
  await assertFails(getDoc(doc(as('b'), 'profileClaims', 'a_ducse-9')));
  await assertFails(updateDoc(doc(as('a'), 'profileClaims', 'a_ducse-9'), { status: 'APPROVED' }));

  await assertSucceeds(updateDoc(doc(as('co'), 'profileClaims', 'a_ducse-9'), { status: 'NEEDS_INFO', question: 'Your student id?', updatedAt: 'x' }));
  await assertSucceeds(updateDoc(doc(as('a'), 'profileClaims', 'a_ducse-9'), { status: 'PENDING', answer: 'It is 12.', updatedAt: 'x' }));

  await assertFails(updateDoc(doc(as('co'), 'profileClaims', 'a_ducse-9'), { status: 'APPROVED' }));
  await assertFails(handOver(as('uni'), 'uni'));
  await assertFails(handOver(as('co'), 'co', 'a_ducse-9', { status: 'APPROVED', email: 'x@example.com' }));
  await assertSucceeds(handOver(as('co'), 'co'));
  await assertFails(handOver(as('co'), 'co'));
  await assertSucceeds(updateDoc(doc(as('a'), 'alumni', 'ducse-9'), { bio: 'Now it is mine.' }));
  await assertFails(updateDoc(doc(owner(), 'alumni', 'ducse-9'), { bio: 'Not any more.' }));
});

test('nobody hands a profile to themselves', async () => {
  await put('profileClaims/co_ducse-9', claim({ requesterId: 'co' }));
  await assertFails(updateDoc(doc(as('co'), 'profileClaims', 'co_ducse-9'), { status: 'REJECTED' }));
  const db = as('co');
  const batch = writeBatch(db);
  batch.update(doc(db, 'profileClaims', 'co_ducse-9'), { status: 'APPROVED' });
  batch.set(doc(db, 'alumni', 'ducse-9'), { ...row('ducse-9', { userId: 'co' }), claimId: 'co_ducse-9' });
  await assertFails(batch.commit());
});

test('the log is signed, dated by the server and never changed', async () => {
  const line = (uid, role, extra = {}) => ({ actorId: uid, actorName: 'N', actorEmail: uid === 'own' ? OWNER : `${uid}@example.com`, actorRole: role, action: 'BANNED', targetType: 'USER', targetId: 'a', targetName: 'A', details: '', university: '', at: serverTimestamp(), createdAt: 'x', ...extra });
  await assertSucceeds(setDoc(doc(as('dep'), 'auditLogs', '1'), line('dep', 'DEPARTMENT_ADMIN')));
  await assertSucceeds(setDoc(doc(as('co'), 'auditLogs', '2'), line('co', 'CO_ADMIN')));
  await assertFails(setDoc(doc(as('dep'), 'auditLogs', '3'), line('dep', 'SUPER_ADMIN')));
  await assertFails(setDoc(doc(as('dep'), 'auditLogs', '3'), line('co', 'CO_ADMIN')));
  await assertFails(setDoc(doc(as('a'), 'auditLogs', '3'), line('a', 'CO_ADMIN')));
  await assertFails(setDoc(doc(as('co'), 'auditLogs', '3'), line('co', 'CO_ADMIN', { at: new Date(0) })));
  await assertFails(deleteDoc(doc(owner(), 'auditLogs', '1')));
  await assertSucceeds(getDocs(collection(owner(), 'auditLogs')));
  await assertFails(getDocs(collection(as('co'), 'auditLogs')));
  await assertSucceeds(getDocs(query(collection(as('co'), 'auditLogs'), where('actorRole', '==', 'DEPARTMENT_ADMIN'))));
  await assertFails(getDocs(collection(as('uni'), 'auditLogs')));
});

test('lists in the panel open for the right people', async () => {
  const roles = (db, role, ...more) => getDocs(query(collection(db, 'admins'), where('role', '==', role), ...more));
  await assertSucceeds(getDocs(collection(owner(), 'admins')));
  await assertSucceeds(roles(as('co'), 'UNIVERSITY_ADMIN'));
  await assertFails(roles(as('co'), 'CO_ADMIN'));
  await assertSucceeds(roles(as('uni'), 'DEPARTMENT_ADMIN', where('university', '==', DU)));
  await assertFails(roles(as('uni'), 'DEPARTMENT_ADMIN', where('university', '==', BUET)));
  await assertFails(getDocs(collection(as('a'), 'admins')));
  await assertSucceeds(getDocs(query(collection(as('co'), 'events'), where('status', '==', 'PENDING'))));
  await assertFails(getDocs(query(collection(as('co2'), 'events'), where('status', '==', 'PENDING'))));
  await assertSucceeds(getDocs(query(collection(as('uni'), 'changeRequests'), where('university', '==', DU))));
  await assertSucceeds(getDocs(query(collection(as('dep'), 'changeRequests'), where('university', '==', DU), where('department', '==', 'Physics'))));
  await assertFails(getDocs(query(collection(as('dep'), 'changeRequests'), where('university', '==', DU))));
  await assertFails(setDoc(doc(as('co'), 'platformSettings', 'global-settings'), { maintenanceMode: true }));
});

test('a suggestion is settled by whoever looks after that place', async () => {
  const ask = (department) => ({ requesterId: 'a', university: DU, department, targetType: 'DEPARTMENT', status: 'PENDING', newValue: '{}' });
  await put('changeRequests/p', ask('Physics'));
  await put('changeRequests/l', ask('Law'));
  const yes = { status: 'APPROVED', reviewedBy: 'x', updatedAt: 'x' };
  await assertFails(updateDoc(doc(as('uni'), 'changeRequests', 'p'), yes));
  await assertSucceeds(updateDoc(doc(as('dep'), 'changeRequests', 'p'), yes));
  await assertFails(updateDoc(doc(as('dep'), 'changeRequests', 'l'), yes));
  await assertSucceeds(updateDoc(doc(as('uni'), 'changeRequests', 'l'), yes));
});

// Firestore gives up after 1000 steps per request, and a full profile takes the most.
test('a profile with every field filled in can still be saved by everyone who may', async () => {
  const full = {
    educationLevel: 'Undergraduate', jobRole: 'Engineer', company: 'BRAC', country: 'Bangladesh', city: 'Dhaka', bio: 'b'.repeat(2000), photoUrl: 'data:image/jpeg;base64,aaaa',
    linkedin: 'https://linkedin.com/in/a', mentorshipOpen: true, skills: ['a', 'b'], sector: 'IT', specialization: 'x', degree: 'BSc', publicDirectoryVisible: true, coverTheme: 'campus',
  };
  const { claimId, ...fresh } = { ...row('m'), ...full };
  await put('users/m', user('m', { ...full, studentId: '12', followedUniversities: [DU] }));
  await assertSucceeds(setDoc(doc(as('m'), 'alumni', 'm'), fresh));
  await assertSucceeds(updateDoc(doc(as('m'), 'alumni', 'm'), { ...full, name: 'New', university: BUET, department: 'Civil', batch: '2016', graduationYear: '2016', bio: 'c', jobRole: 'x', company: 'y', city: 'z', country: 'q', linkedin: '', photoUrl: '', updatedAt: 'y', isVerified: false }));
  await assertSucceeds(updateDoc(doc(as('m'), 'users', 'm'), { ...full, name: 'New', university: BUET, department: 'Civil', graduationYear: '2016', bio: 'c', jobRole: 'x', company: 'y', city: 'z', country: 'q', linkedin: '', photoUrl: '', portfolioUrl: 'https://a.b', studentId: '1', updatedAt: 'y', isVerifiedAlumni: false }));
  for (const who of ['dep', 'co']) await assertSucceeds(setDoc(doc(as(who), 'alumni', `rec-${who}`), { ...fresh, id: `rec-${who}`, userId: '' }));
  for (const who of ['dep', 'co']) await assertSucceeds(updateDoc(doc(as(who), 'alumni', 'rec-dep'), { ...full, jobRole: who, bio: 'c', updatedAt: who }));
  await put('profileClaims/a_ducse-9', claim());
  const db = as('co');
  const batch = writeBatch(db);
  const shared = { ...full, name: 'Kazi', university: DU, department: 'Physics', graduationYear: '1998', updatedAt: 'x' };
  const { mentorshipOpen, skills, publicDirectoryVisible, coverTheme, ...account } = shared;
  batch.update(doc(db, 'profileClaims', 'a_ducse-9'), { status: 'APPROVED', reviewedBy: 'co', reviewerComment: '', updatedAt: 'x' });
  batch.set(doc(db, 'alumni', 'ducse-9'), { ...row('ducse-9', { userId: 'a', isVerified: true }), ...shared, claimId: 'a_ducse-9' });
  batch.update(doc(db, 'users', 'a'), { ...account, claimId: 'a_ducse-9', profileType: 'Alumni', role: 'ALUMNI', isVerifiedAlumni: true });
  batch.delete(doc(db, 'alumni', 'a'));
  await assertSucceeds(batch.commit());
});

test('a wish for a card is one per person, and only the right people count them', async () => {
  const wish = { name: 'Name a', university: DU, finish: 'midnight', createdAt: 'x' };
  await assertSucceeds(setDoc(doc(as('a'), 'cardWishes', 'a'), wish));
  await assertSucceeds(getDoc(doc(as('b'), 'cardWishes', 'b')));
  await assertFails(setDoc(doc(as('a'), 'cardWishes', 'b'), wish));
  await assertFails(setDoc(doc(as('a'), 'cardWishes', 'a'), { ...wish, name: 'Someone else' }));
  await assertFails(setDoc(doc(as('a'), 'cardWishes', 'a'), { ...wish, finish: 'diamond' }));
  await assertFails(getDoc(doc(as('b'), 'cardWishes', 'a')));
  await assertFails(getDocs(collection(as('uni'), 'cardWishes')));
  await assertSucceeds(getDocs(collection(as('co'), 'cardWishes')));
  await assertSucceeds(deleteDoc(doc(as('a'), 'cardWishes', 'a')));
});
