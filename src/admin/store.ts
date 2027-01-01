import {
  addDoc, collection, deleteField, doc, getCountFromServer, getDoc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, startAfter, updateDoc, where, writeBatch,
  type QueryConstraint,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { checkFact, findBatch, readChange } from '../member/facts';
import type { AlumniRecord, Batch, ChangeRequest, PlatformSetting, ProfileClaimRequest, UserProfile, VerificationRequest } from '../types';
import { webLink } from '../utils/webLink';
import { batchDocId, departmentDocId, isStaff, seatId, universityDocId, type AdminPerson, type AdminRole, type Work } from './powers';

/** Everything the panel does goes straight to Firestore, signed in as the person doing it. Its rules decide. */

const now = () => new Date().toISOString();
const all = async <T>(name: string, ...parts: QueryConstraint[]): Promise<T[]> =>
  (await getDocs(query(collection(db, name), ...parts))).docs.map((d) => ({ ...d.data(), id: d.id }) as T);
const newest = <T extends { createdAt?: string }>(rows: T[]) => rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
/** Firestore takes no empty places. */
const given = <T extends object>(data: T) => Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));

export interface LogLine { id: string; actorName: string; actorRole: AdminRole; action: string; targetName: string; details: string; createdAt: string }

export async function log(me: AdminPerson, action: string, target: { type: string; id: string; name: string; university?: string }, details = '') {
  await addDoc(collection(db, 'auditLogs'), {
    actorId: me.userId, actorName: me.name, actorEmail: auth.currentUser?.email || '', actorRole: me.role,
    action, targetType: target.type, targetId: target.id, targetName: target.name.slice(0, 200), university: target.university || '',
    details: details.slice(0, 1000), at: serverTimestamp(), createdAt: now(),
  }).catch((error) => console.warn('The log was not written:', error));
}

const tell = (recipientId: string, type: string, title: string, message: string, actionUrl = '/account') =>
  addDoc(collection(db, 'notifications'), { recipientId, type, title, message: message.slice(0, 1400), actionUrl, read: false, createdAt: now() }).then(() => undefined, () => undefined);

export async function loadLog(me: AdminPerson): Promise<LogLine[]> {
  if (me.role === 'SUPER_ADMIN') return all<LogLine>('auditLogs', orderBy('createdAt', 'desc'), limit(200));
  const parts = await Promise.all((['UNIVERSITY_ADMIN', 'DEPARTMENT_ADMIN'] as const).map((role) => all<LogLine>('auditLogs', where('actorRole', '==', role), limit(300))));
  return newest(parts.flat()).slice(0, 200);
}

/* ---------- Members ---------- */

export interface Counts { members: number; graduates: number; students: number; banned: number; thisWeek: number }

export async function loadCounts(): Promise<Counts> {
  const count = async (...parts: QueryConstraint[]) => (await getCountFromServer(query(collection(db, 'users'), ...parts))).data().count;
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const [members, graduates, students, banned, thisWeek] = await Promise.all([
    count(), count(where('profileType', '==', 'Alumni')), count(where('profileType', '==', 'Student')), count(where('status', '==', 'SUSPENDED')), count(where('createdAt', '>=', weekAgo)),
  ]);
  return { members, graduates, students, banned, thisWeek };
}

export type Member = UserProfile & { banReason?: string; bannedAt?: string; bannedBy?: string; claimId?: string };
export const PAGE = 100;

export const loadMembers = (after?: string) => all<Member>('users', orderBy('createdAt', 'desc'), ...(after ? [startAfter(after)] : []), limit(PAGE));
export const findByEmail = async (email: string) => (await all<Member>('users', where('email', '==', email.trim().toLowerCase()), limit(1)))[0];

/** Someone's rows in the public lists. */
async function rowsOf(uid: string) {
  const found = await Promise.all(['alumni', 'students'].map((name) => getDocs(query(collection(db, name), where('userId', '==', uid)))));
  return found.flatMap((rows) => rows.docs);
}

export async function setBanned(me: AdminPerson, person: Member, banned: boolean, reason = '') {
  const rows = await rowsOf(person.uid);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', person.uid), banned
    ? { status: 'SUSPENDED', banReason: reason.trim(), bannedAt: now(), bannedBy: me.name, updatedAt: now() }
    : { status: 'APPROVED', banReason: deleteField(), bannedAt: deleteField(), bannedBy: deleteField(), updatedAt: now() });
  rows.forEach((row) => batch.update(row.ref, { status: banned ? 'SUSPENDED' : 'APPROVED', updatedAt: now() }));
  await batch.commit();
  if (!banned) await tell(person.uid, 'ACCOUNT', 'Your account is open again', 'You can use AlumniSphere as before.');
  await log(me, banned ? 'BANNED' : 'UNBANNED', { type: 'USER', id: person.uid, name: person.name, university: person.university }, reason);
}

export async function setBadge(me: AdminPerson, person: Pick<Member, 'uid' | 'name' | 'university'>, on: boolean) {
  const rows = (await rowsOf(person.uid)).filter((row) => row.ref.parent.id === 'alumni');
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', person.uid), { isVerifiedAlumni: on, updatedAt: now() });
  rows.forEach((row) => batch.update(row.ref, { isVerified: on, updatedAt: now() }));
  await batch.commit();
  await tell(person.uid, 'VERIFICATION', on ? 'You are verified' : 'Your verified badge was removed', on ? 'The verified badge is now on your profile.' : 'Write to us if you think this is a mistake.');
  await log(me, on ? 'BADGE_GIVEN' : 'BADGE_REMOVED', { type: 'USER', id: person.uid, name: person.name, university: person.university });
}

/** Takes the data away. The sign-in itself stays with Firebase, so only a ban keeps someone out. */
export async function deleteMember(me: AdminPerson, person: Member) {
  const rows = await rowsOf(person.uid);
  const batch = writeBatch(db);
  rows.forEach((row) => batch.delete(row.ref));
  batch.delete(doc(db, 'cardWishes', person.uid));
  batch.delete(doc(db, 'users', person.uid));
  await batch.commit();
  await log(me, 'MEMBER_DELETED', { type: 'USER', id: person.uid, name: person.name, university: person.university });
}

/* ---------- Badge requests ---------- */

export const loadBadgeRequests = async () => newest(await all<VerificationRequest>('verificationRequests', where('status', '==', 'PENDING'), limit(100)));

export async function settleBadge(me: AdminPerson, request: VerificationRequest, yes: boolean, comment: string) {
  await updateDoc(doc(db, 'verificationRequests', request.id), { status: yes ? 'APPROVED' : 'REJECTED', reviewedBy: me.name, reviewerComment: comment.trim(), updatedAt: now() });
  if (yes) return setBadge(me, { uid: request.userId, name: request.userName, university: request.university }, true);
  await tell(request.userId, 'VERIFICATION', 'We could not verify you yet', comment.trim() || 'The proof did not show enough. You can send another one.');
  await log(me, 'BADGE_REFUSED', { type: 'USER', id: request.userId, name: request.userName, university: request.university }, comment);
}

/* ---------- Handing over a profile ---------- */

export const loadClaims = async () => newest(await all<ProfileClaimRequest>('profileClaims', limit(200)));

export async function askBack(me: AdminPerson, claim: ProfileClaimRequest, question: string) {
  await updateDoc(doc(db, 'profileClaims', claim.id), { status: 'NEEDS_INFO', question: question.trim(), reviewedBy: me.name, updatedAt: now() });
  await tell(claim.requesterId, 'PROFILE_CLAIM', 'One question about your profile', `About ${claim.targetName}: ${question.trim()} Answer it on your account page.`);
  await log(me, 'HANDOVER_QUESTION', { type: 'PROFILE', id: claim.targetAlumniId, name: claim.targetName, university: claim.university }, question);
}

export async function refuseClaim(me: AdminPerson, claim: ProfileClaimRequest, reason: string) {
  await updateDoc(doc(db, 'profileClaims', claim.id), { status: 'REJECTED', reviewedBy: me.name, reviewerComment: reason.trim(), updatedAt: now() });
  await tell(claim.requesterId, 'PROFILE_CLAIM', 'We could not hand over the profile', reason.trim() || 'We could not be sure that it is you. Write to us if you can show more.');
  await log(me, 'HANDOVER_REFUSED', { type: 'PROFILE', id: claim.targetAlumniId, name: claim.targetName, university: claim.university }, reason);
}

/** The profile, the account and the request change together, or nothing does. */
export async function handOver(me: AdminPerson, claim: ProfileClaimRequest, listed?: AlumniRecord) {
  const found = await getDoc(doc(db, 'users', claim.requesterId));
  if (!found.exists()) throw new Error('This person no longer has an account.');
  const account = found.data() as Member;
  const target = { ...(listed || {}), ...(await getDoc(doc(db, 'alumni', claim.targetAlumniId))).data() } as Partial<AlumniRecord>;
  const own = <K extends keyof UserProfile & keyof AlumniRecord>(key: K) => String(account[key] || target[key] || '');
  // What the profile was known for comes from the profile. The rest stays as the person wrote it.
  const shared = {
    name: target.name || claim.targetName,
    university: target.university || claim.university || account.university || '',
    department: target.department || claim.department || account.department || '',
    graduationYear: target.graduationYear || claim.graduationYear || account.graduationYear || '',
    educationLevel: target.educationLevel || account.educationLevel || 'Undergraduate',
    jobRole: own('jobRole'), company: own('company'), country: own('country'), city: own('city'), bio: own('bio'), photoUrl: own('photoUrl'),
    linkedin: webLink(own('linkedin')), sector: own('sector'), specialization: own('specialization'), degree: own('degree'), updatedAt: now(),
  };
  const { email: _email, studentId: _studentId, ...rest } = target;
  const batch = writeBatch(db);
  batch.update(doc(db, 'profileClaims', claim.id), { status: 'APPROVED', reviewedBy: me.name, reviewerComment: '', updatedAt: now() });
  batch.set(doc(db, 'alumni', claim.targetAlumniId), given({
    ...rest, ...shared, id: claim.targetAlumniId, userId: claim.requesterId, claimId: claim.id, batch: target.batch || shared.graduationYear,
    isVerified: true, status: 'APPROVED', mentorshipOpen: account.mentorshipOpen !== false, publicDirectoryVisible: true, createdAt: target.createdAt || now(),
  }));
  batch.update(doc(db, 'users', claim.requesterId), {
    ...shared, claimId: claim.id, profileType: 'Alumni', role: account.role === 'STUDENT' ? 'ALUMNI' : account.role, isVerifiedAlumni: true,
  });
  if ((await getDoc(doc(db, 'alumni', claim.requesterId))).exists()) batch.delete(doc(db, 'alumni', claim.requesterId));
  await batch.commit();
  await tell(claim.requesterId, 'PROFILE_CLAIM', 'The profile is yours now', `${shared.name}'s profile belongs to your account. Open it and bring it up to date.`);
  await log(me, 'HANDED_OVER', { type: 'PROFILE', id: claim.targetAlumniId, name: shared.name, university: shared.university }, `To ${claim.requesterName}, ${claim.requesterEmail}`);
}

/* ---------- Administrators ---------- */

export async function loadAdmins(me: AdminPerson): Promise<AdminPerson[]> {
  if (me.role === 'SUPER_ADMIN') return all<AdminPerson>('admins');
  if (me.role === 'UNIVERSITY_ADMIN') return all<AdminPerson>('admins', where('role', '==', 'DEPARTMENT_ADMIN'), where('university', '==', me.university));
  return (await Promise.all((['UNIVERSITY_ADMIN', 'DEPARTMENT_ADMIN'] as const).map((role) => all<AdminPerson>('admins', where('role', '==', role))))).flat();
}

export async function appoint(me: AdminPerson, person: Member, role: AdminRole, university: string, department: string, can: AdminPerson['can']) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'admins', person.uid), {
    userId: person.uid, name: person.name, email: person.email, role,
    university: role === 'CO_ADMIN' ? '' : university, department: role === 'DEPARTMENT_ADMIN' ? department : '',
    can: role === 'CO_ADMIN' ? can : {}, addedBy: me.userId, createdAt: now(), updatedAt: now(),
  });
  if (role === 'DEPARTMENT_ADMIN') {
    const seat = doc(db, 'departmentSeats', seatId(university, department));
    const taken = await getDoc(seat);
    if (taken.exists()) throw new Error(`${taken.data().name} already looks after this department. Remove them first.`);
    batch.set(seat, { userId: person.uid, name: person.name, university, department, open: false, updatedAt: now() });
  }
  await batch.commit();
  const place = role === 'CO_ADMIN' ? 'AlumniSphere' : [department, university].filter(Boolean).join(', ');
  await tell(person.uid, 'ADMIN_ASSIGNMENT', 'You are an administrator now', `You look after ${place}. Open the admin panel with this same account.`, '/admin');
  await log(me, 'ADMIN_ADDED', { type: 'ADMIN', id: person.uid, name: person.name, university }, `${role}: ${place}`);
}

export async function setWork(me: AdminPerson, person: AdminPerson, can: Partial<Record<Work, boolean>>) {
  await updateDoc(doc(db, 'admins', person.userId), { can, updatedAt: now() });
  await log(me, 'ADMIN_WORK_CHANGED', { type: 'ADMIN', id: person.userId, name: person.name }, Object.keys(can).filter((key) => can[key as Work]).join(', ') || 'nothing');
}

export async function dismiss(me: AdminPerson, person: AdminPerson) {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'admins', person.userId));
  if (person.role === 'DEPARTMENT_ADMIN') batch.delete(doc(db, 'departmentSeats', seatId(person.university, person.department)));
  await batch.commit();
  await tell(person.userId, 'ADMIN_ASSIGNMENT', 'You are no longer an administrator', 'Your own profile stays as it is.');
  await log(me, 'ADMIN_REMOVED', { type: 'ADMIN', id: person.userId, name: person.name, university: person.university }, person.role);
}

/* ---------- Universities and departments ---------- */

/** The same name is written with "&" by some and with "and" by others. */
const spellings = (name: string) => [...new Set([name, name.replace(/ & /g, ' and '), name.replace(/ and /gi, ' & ')])];
/** The questions that find everything of someone's own campus. */
function places(me: AdminPerson): QueryConstraint[][] {
  return spellings(me.university).flatMap((university) => (me.role === 'DEPARTMENT_ADMIN' ? spellings(me.department) : ['']).map((department) =>
    [where('university', '==', university), ...(department ? [where('department', '==', department)] : [])]));
}

export interface Seat { userId: string; name: string; university: string; department: string; open: boolean }
export const loadSeat = async (university: string, department: string) => (await getDoc(doc(db, 'departmentSeats', seatId(university, department)))).data() as Seat | undefined;
export const openSeat = (university: string, department: string, open: boolean) => updateDoc(doc(db, 'departmentSeats', seatId(university, department)), { open, updatedAt: now() });

export type CampusText = Partial<Record<'shortName' | 'location' | 'website' | 'overview' | 'logoUrl' | 'description' | 'established' | 'status', string>>;

/** Links that are not links would be shown to everyone, so they stop here with a reason. */
function checked(changes: CampusText): CampusText {
  const clean = Object.fromEntries(Object.entries(changes).map(([key, value]) => [key, (value || '').trim()])) as CampusText;
  (['website', 'logoUrl'] as const).forEach((key) => {
    if (!clean[key]) return;
    const link = webLink(clean[key]);
    if (!link) throw new Error(key === 'website' ? 'The website must start with https://' : 'The logo must be a web address that starts with https://');
    clean[key] = link;
  });
  return clean;
}

export async function saveUniversity(me: AdminPerson, name: string, changes: CampusText, more: { type?: string } = {}) {
  const id = universityDocId(name);
  await setDoc(doc(db, 'universities', id), { id, name, ...checked(changes), ...more, updatedAt: now() }, { merge: true });
  await log(me, more.type ? 'UNIVERSITY_ADDED' : 'UNIVERSITY_EDITED', { type: 'UNIVERSITY', id, name, university: name }, Object.keys(changes).join(', '));
}

export async function saveDepartment(me: AdminPerson, university: string, name: string, group: string, changes: CampusText) {
  const id = departmentDocId(university, name);
  const place = doc(db, 'departments', id);
  const isNew = !(await getDoc(place)).exists();
  const clean = { ...checked(changes), updatedAt: now() };
  await (isNew ? setDoc(place, { id, name, university, group, ...clean }) : updateDoc(place, clean));
  await log(me, 'DEPARTMENT_EDITED', { type: 'DEPARTMENT', id, name: `${name}, ${university}`, university }, Object.keys(changes).join(', '));
}

export interface Proposal { id: string; university: string; department: string; changes: CampusText; note: string; byId: string; byName: string; status: 'PENDING' | 'ACCEPTED' | 'DECLINED'; createdAt: string }

/** A department with its own admin is asked first. */
export async function propose(me: AdminPerson, university: string, department: string, changes: CampusText, note: string) {
  const { shortName: _a, location: _b, overview: _c, status: _d, ...allowed } = checked(changes);
  const seat = await loadSeat(university, department);
  await addDoc(collection(db, 'departmentEdits'), { university, department, changes: allowed, note: note.trim().slice(0, 500), byId: me.userId, byName: me.name, status: 'PENDING', createdAt: now() });
  if (seat) await tell(seat.userId, 'CHANGE_REQUEST', `${me.name} suggests a change`, `For ${department}. Open the admin panel to look at it.`, '/admin');
  await log(me, 'CHANGE_SUGGESTED', { type: 'DEPARTMENT', id: departmentDocId(university, department), name: `${department}, ${university}`, university });
}

export async function loadProposals(me: AdminPerson): Promise<Proposal[]> {
  return newest((await Promise.all(places(me).map((parts) => all<Proposal>('departmentEdits', ...parts)))).flat());
}

export async function settleProposal(me: AdminPerson, proposal: Proposal, yes: boolean, group: string) {
  if (yes) await saveDepartment(me, proposal.university, proposal.department, group, proposal.changes);
  await updateDoc(doc(db, 'departmentEdits', proposal.id), { status: yes ? 'ACCEPTED' : 'DECLINED' });
  await tell(proposal.byId, 'CHANGE_REQUEST', yes ? 'Your change is online' : 'Your change was not used', `${proposal.department}, ${proposal.university}`, '/admin');
}

/* ---------- What members suggested about their campus ---------- */

export async function loadSuggestions(me: AdminPerson): Promise<ChangeRequest[]> {
  const pending = where('status', '==', 'PENDING');
  if (isStaff(me, 'content')) return newest(await all<ChangeRequest>('changeRequests', pending, limit(200)));
  const found = await Promise.all(places(me).map((parts) => all<ChangeRequest>('changeRequests', ...parts)));
  return newest(found.flat().filter((r) => r.status === 'PENDING'));
}

const TEXTS = ['overview', 'location', 'website', 'shortName', 'description', 'established'] as const;

export async function settleSuggestion(me: AdminPerson, request: ChangeRequest, yes: boolean, comment: string, batches: Batch[], groupOf: (name: string) => string) {
  const sent = readChange(request.newValue);
  const university = request.university || (request.targetType === 'UNIVERSITY' ? request.targetTitle : '');
  const department = request.department || '';
  if (yes) {
    // The place is worked out here from what was shown, never from an address that was sent in.
    const texts = Object.fromEntries(TEXTS.filter((key) => typeof sent[key] === 'string').map((key) => [key, sent[key]])) as CampusText;
    const year = String(sent.year || '');
    if (request.targetType === 'UNIVERSITY') await saveUniversity(me, request.targetTitle, texts);
    else if (request.targetType === 'DEPARTMENT' && sent.newDepartment) {
      const name = String(checkFact('newDepartment', String(sent.newDepartment)).value || '');
      if (name) await saveDepartment(me, university, name, groupOf(name), { status: 'Active' });
    } else if (request.targetType === 'DEPARTMENT' && department) {
      const { overview: _a, location: _b, shortName: _c, ...own } = texts;
      await saveDepartment(me, university, department, groupOf(department), own);
    } else if (request.targetType === 'BATCH' && department && /^\d{4}$/.test(year)) {
      const facts = Object.fromEntries((['batchName', 'studentsCount', 'historicalMilestones'] as const)
        .filter((field) => sent[field] !== undefined).map((field) => [field, checkFact(field, String(sent[field])).value]).filter(([, value]) => value !== undefined));
      await saveBatch(me, university, department, year, facts, batches, request.requesterName);
    }
  }
  await updateDoc(doc(db, 'changeRequests', request.id), { status: yes ? 'APPROVED' : 'REJECTED', reviewedBy: me.name, reviewerComment: comment.trim(), reviewedAt: now(), updatedAt: now() });
  await tell(request.requesterId, 'CHANGE_REQUEST', yes ? 'Your addition is live' : 'We could not use your addition',
    yes ? `Thank you. What you added about ${request.targetTitle} is on the site now.` : `About ${request.targetTitle}. ${comment.trim() || 'It could not be confirmed.'}`);
  await log(me, yes ? 'SUGGESTION_USED' : 'SUGGESTION_REFUSED', { type: request.targetType, id: request.id, name: request.targetTitle, university }, comment);
}

export async function saveBatch(me: AdminPerson, university: string, department: string, year: string, facts: Partial<Batch>, batches: Batch[], addedBy = '') {
  const id = batchDocId(university, department, year);
  await setDoc(doc(db, 'batches', id), {
    studentsCount: 0, employedRate: 0, higherStudyRate: 0, internationalRate: 0, entrepreneursRate: 0,
    ...given(findBatch(batches, university, department, year) || {}), ...facts, id, year, university, department, addedBy, updatedAt: now(),
  });
  await log(me, 'BATCH_EDITED', { type: 'BATCH', id, name: `${department}, class of ${year}`, university });
}

/* ---------- Profiles without an account ---------- */

export async function saveProfile(me: AdminPerson, record: Partial<AlumniRecord> & { name: string; university: string; department: string }) {
  const id = record.id || `rec-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const { email: _email, studentId: _studentId, ...rest } = record;
  const linkedin = (rest.linkedin || '').trim() ? webLink(rest.linkedin) : '';
  if ((rest.linkedin || '').trim() && !linkedin) throw new Error('The LinkedIn link must start with https://');
  await setDoc(doc(db, 'alumni', id), given({
    batch: rest.graduationYear || '', graduationYear: '', jobRole: '', company: '', country: '', isVerified: false, createdAt: now(), userId: '',
    status: 'APPROVED', ...rest, linkedin, id, updatedAt: now(),
  }));
  await log(me, record.id ? record.status === 'REJECTED' ? 'PROFILE_HIDDEN' : 'PROFILE_EDITED' : 'PROFILE_ADDED', { type: 'PROFILE', id, name: record.name, university: record.university });
}

/* ---------- The whole site ---------- */

export async function saveSettings(me: AdminPerson, changes: Partial<PlatformSetting>) {
  await setDoc(doc(db, 'platformSettings', 'global-settings'), { ...changes, updatedBy: me.userId, updatedAt: now() }, { merge: true });
  await log(me, 'SETTINGS_CHANGED', { type: 'SITE', id: 'global-settings', name: 'AlumniSphere' }, Object.entries(changes).map(([key, value]) => (typeof value === 'boolean' ? `${key}: ${value ? 'on' : 'off'}` : key)).join(', '));
}

