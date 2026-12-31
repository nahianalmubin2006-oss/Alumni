import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const server = readFileSync(new URL('../server.ts', import.meta.url), 'utf8');
const adminLogin = readFileSync(new URL('../src/views/admin/AdminLoginView.tsx', import.meta.url), 'utf8');

test('Firestore rules deny access by default', () => {
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
});

test('self-registration cannot create privileged or pre-approved profiles', () => {
  assert.match(rules, /request\.resource\.data\.role == 'STUDENT' && request\.resource\.data\.profileType == 'Student'/);
  assert.match(rules, /request\.resource\.data\.role == 'ALUMNI' && request\.resource\.data\.profileType == 'Alumni'/);
  assert.match(rules, /request\.resource\.data\.status == 'PENDING'/);
  assert.match(rules, /request\.resource\.data\.get\('assignedUniversity', ''\) == ''/);
});

test('institution admins cannot move alumni or student records outside their assigned scope', () => {
  assert.match(rules, /isDepartmentAdmin\(resource\.data\.university, resource\.data\.department\)[\s\S]{0,220}request\.resource\.data\.university == resource\.data\.university[\s\S]{0,250}request\.resource\.data\.department == resource\.data\.department/);
  assert.match(rules, /canManageDirectory\([\s\S]{0,120}request\.resource\.data\.university,\s*request\.resource\.data\.department/);
});

test('profile claims require an authenticated claimant and privileged review', () => {
  assert.match(rules, /match \/profileClaims\/\{claimId\}/);
  assert.match(rules, /request\.resource\.data\.requesterId == request\.auth\.uid/);
  assert.match(rules, /allow update: if isSuperAdmin\(\)[\s\S]{0,300}request\.resource\.data\.status in \['APPROVED', 'REJECTED'\]/);
  assert.match(rules, /match \/profileClaims\/\{claimId\}[\s\S]{0,4000}allow delete: if false;/);
});

test('audit records are immutable and created only by trusted Super Admins', () => {
  assert.match(rules, /match \/auditLogs\/\{logId\}[\s\S]{0,300}allow create: if isSuperAdmin\(\);[\s\S]{0,250}allow update, delete: if false;/);
});

test('API responses get baseline security headers and JSON body limits', () => {
  assert.match(server, /X-Content-Type-Options/);
  assert.match(server, /X-Frame-Options/);
  assert.match(server, /Cache-Control', 'no-store'/);
  assert.match(server, /express\.json\(\{ limit: '1mb' \}\)/);
});


test('admin portal exposes four explicit roles and enforces role matching', () => {
  assert.match(adminLogin, /Super Admin Login/);
  assert.match(adminLogin, /Co-admin Login/);
  assert.match(adminLogin, /University Admin Login/);
  assert.match(adminLogin, /Department Admin Login/);
  assert.match(adminLogin, /authenticatedUser\.role !== selectedLoginRole/);
});

test('Firebase admin session exchange recognizes approved institution roles', () => {
  assert.match(server, /!ADMIN_ROLES\.includes\(user\.role\) \|\| user\.status !== 'APPROVED'/);
});


test('institution login skips central password authentication and uses Firebase role exchange', () => {
  assert.match(adminLogin, /loginAdmin\(email\.trim\(\), password, selectedLoginRole\)/);
  assert.match(readFileSync(new URL('../src/context/AdminContext.tsx', import.meta.url), 'utf8'), /expectedRole !== 'UNIVERSITY_ADMIN' && expectedRole !== 'DEPARTMENT_ADMIN'/);
});


test('Super Admin login establishes Firebase auth before legacy server fallback', () => {
  const adminContext = readFileSync(new URL('../src/context/AdminContext.tsx', import.meta.url), 'utf8');
  assert.match(adminContext, /expectedRole !== 'UNIVERSITY_ADMIN' && expectedRole !== 'DEPARTMENT_ADMIN' && expectedRole !== 'SUPER_ADMIN'/);
  assert.match(adminContext, /Super Admins should establish a Firebase session/);
});


test('profile photos are uploaded by their owner only, and lose hidden location data', () => {
  const storage = readFileSync(new URL('../storage.rules', import.meta.url), 'utf8');
  const account = readFileSync(new URL('../src/views/AccountView.tsx', import.meta.url), 'utf8');
  assert.match(storage, /request\.auth\.uid == userId/);
  assert.match(storage, /allow get: if true;/);
  assert.match(account, /uploadBytes\(imageRef, copy,/);
  assert.doesNotMatch(server, /upload-avatar/);
});

test('passwords and sign-up details are never kept in the browser or written in the code', () => {
  const auth = readFileSync(new URL('../src/context/AuthContext.tsx', import.meta.url), 'utf8');
  const dashboard = readFileSync(new URL('../src/views/admin/AdminDashboardView.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(auth, /(local|session)Storage\.setItem/);
  assert.doesNotMatch(dashboard, /password: '/);
});

test('institution admin request form uses database-driven university and department options', () => {
  assert.match(adminLogin, /fetch\('\/api\/admin\/request-options'\)/);
  assert.match(adminLogin, /Select University/);
  assert.match(adminLogin, /Select Department/);
  assert.match(adminLogin, /department\.universityId === institutionUniversity/);
  assert.match(adminLogin, /universityId: selectedUniversity\.id/);
  assert.match(adminLogin, /departmentId: institutionRole === 'DEPARTMENT_ADMIN' \? selectedDepartment\?\.id/);
  assert.doesNotMatch(adminLogin, /University \(exact name\).*<input/s);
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
  assert.match(adminLogin, /fetch\('\/api\/admin\/applications\/my-requests'/);
  assert.match(adminLogin, /Your admin access requests/);
  assert.match(server, /app\.firebaseUid === identity\.uid \|\| \(identity\.emailVerified && app\.email === identity\.email\)/);
});

test('approving institution requests assigns only the requested role and validated scope', () => {
  assert.match(server, /assignedUniversity: validUni\?\.name \|\| ''/);
  assert.match(server, /assignedDepartment: validDept\?\.name \|\| ''/);
  assert.match(server, /d\.id === normalizedDepartmentId && d\.universityId === validUni\.id/);
  assert.match(server, /You cannot review your own administrator request/);
});
