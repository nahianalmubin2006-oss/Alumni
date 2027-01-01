import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isStaff, mayAppoint, seatId } from '../src/admin/powers.ts';

const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');

test('Firestore rules deny access by default', () => {
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
});

test('self-registration cannot create privileged or pre-approved profiles', () => {
  assert.match(rules, /request\.resource\.data\.role == 'STUDENT' && request\.resource\.data\.profileType == 'Student'/);
  assert.match(rules, /request\.resource\.data\.role == 'ALUMNI' && request\.resource\.data\.profileType == 'Alumni'/);
  assert.match(rules, /request\.resource\.data\.status == 'PENDING'/);
  assert.match(rules, /request\.resource\.data\.get\('assignedUniversity', ''\) == ''/);
});

test('API responses get baseline security headers and JSON body limits', () => {
  assert.match(server, /X-Content-Type-Options/);
  assert.match(server, /X-Frame-Options/);
  assert.match(server, /Cache-Control', 'no-store'/);
  assert.match(server, /express\.json\(\{ limit: '1mb' \}\)/);
});


test('Firebase admin session exchange recognizes approved institution roles', () => {
  assert.match(server, /!ADMIN_ROLES\.includes\(user\.role\) \|\| user\.status !== 'APPROVED'/);
});


test('profile photos are redrawn small, which removes hidden location data', () => {
  const account = readFileSync(new URL('../src/views/AccountView.tsx', import.meta.url), 'utf8');
  assert.match(account, /shrinkImage\(file, 256, 'image\/jpeg'\)/);
  assert.match(rules, /shortText\(data, 'photoUrl', 400000\)/);
  assert.doesNotMatch(server, /upload-avatar/);
});

test('passwords and sign-up details are never kept in the browser or written in the code', () => {
  const auth = readFileSync(new URL('../src/context/AuthContext.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(auth, /(local|session)Storage\.setItem/);
});

test('institution admin requests are validated against the server catalog and department scope', () => {
  assert.match(server, /app\.get\('\/api\/admin\/request-options'/);
  assert.match(server, /Selected university does not exist in the database/);
  assert.match(server, /Selected department does not exist or does not belong to the selected university/);
  assert.match(server, /A pending request for this role and institution scope already exists/);
  assert.match(server, /catalog\.universities\.find\(\(u\) => u\.id === normalizedUniversityId\)/);
  assert.match(server, /catalog\.departments\.find\(\(d\) => d\.id === normalizedDepartmentId && d\.universityId === validUni\.id\)/);
});

test('institution admin request history is bound to the authenticated Firebase identity', () => {
  assert.match(server, /app\.firebaseUid === identity\.uid \|\| \(identity\.emailVerified && app\.email === identity\.email\)/);
});

test('approving institution requests assigns only the requested role and validated scope', () => {
  assert.match(server, /assignedUniversity: validUni\?\.name \|\| ''/);
  assert.match(server, /assignedDepartment: validDept\?\.name \|\| ''/);
  assert.match(server, /d\.id === normalizedDepartmentId && d\.universityId === validUni\.id/);
  assert.match(server, /You cannot review your own administrator request/);
});

test('the panel shows each kind of administrator only what the rules let them do', () => {
  const person = (role, extra = {}) => ({ userId: 'x', name: 'X', email: 'x@example.com', role, university: '', department: '', can: {}, ...extra });
  const owner = person('SUPER_ADMIN');
  const helper = person('CO_ADMIN', { can: { admins: true, members: true } });
  assert.ok(['CO_ADMIN', 'UNIVERSITY_ADMIN', 'DEPARTMENT_ADMIN'].every((role) => mayAppoint(owner, role)));
  assert.equal(mayAppoint(helper, 'CO_ADMIN'), false);
  assert.equal(mayAppoint(helper, 'DEPARTMENT_ADMIN'), true);
  assert.equal(mayAppoint(owner, 'SUPER_ADMIN'), false);
  assert.equal(isStaff(helper, 'content'), false);
  // Ticks mean nothing for the two smaller kinds.
  assert.equal(isStaff(person('UNIVERSITY_ADMIN', { can: { members: true } }), 'members'), false);
  assert.equal(seatId('Bangladesh University of Engineering & Technology', 'Computer Science & Engineering'), 'bangladeshuniversityofengineeringandtechnology-computerscienceandengineering');
});
