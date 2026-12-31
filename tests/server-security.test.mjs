// Starts the real server in production mode and attacks it over HTTP.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, scryptSync } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const PORT = 4300 + Math.floor(Math.random() * 500);
const base = `http://127.0.0.1:${PORT}`;
const data = mkdtempSync(path.join(tmpdir(), 'alumni-test-'));
const hash = (password) => {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
};
const admin = (id, role, extra = {}) => ({
  id, email: `${id}@example.com`, name: id, role, status: 'APPROVED', passwordHash: hash(`${id}-password-1`), createdAt: '1', updatedAt: '1', ...extra,
});
let server;
let madeDist = false;

const call = async (method, url, { body, token, ip } = {}) => {
  const response = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      // One trusted proxy: the server uses the last address, not whatever a client puts first.
      'X-Forwarded-For': `6.6.6.${Math.floor(Math.random() * 250)}, ${ip || '10.0.0.1'}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = {};
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: response.status, headers: response.headers, text, json };
};
const login = (id, ip) => call('POST', '/api/admin/auth/login', { ip, body: { email: `${id}@example.com`, password: `${id}-password-1` } });

before(async () => {
  if (!existsSync(path.join(root, 'dist/index.html'))) {
    mkdirSync(path.join(root, 'dist'), { recursive: true });
    writeFileSync(path.join(root, 'dist/index.html'), '<!doctype html><title>test</title>');
    madeDist = true;
  }
  writeFileSync(path.join(data, 'admin-database.json'), JSON.stringify({
    users: [
      admin('boss', 'SUPER_ADMIN'), admin('second', 'SUPER_ADMIN'), admin('helper', 'CO_ADMIN'), admin('locked', 'ADMIN'), admin('fired', 'ADMIN'),
      admin('nopass', 'ADMIN', { passwordHash: '' }),
    ],
    auditLogs: [],
    adminApplications: [
      { id: 'takeover', type: 'UNIVERSITY_ADMIN', name: 'x', email: 'second@example.com', firebaseUid: 'u-x', universityId: 'uni-university-of-dhaka', university: 'University of Dhaka', status: 'PENDING', createdAt: '1' },
      { id: 'co', type: 'CO_ADMIN', name: 'New', email: 'new@example.com', firebaseUid: 'u-new', status: 'PENDING', createdAt: '1' },
      { id: 'unproven', type: 'CO_ADMIN', name: 'Old', email: 'old@example.com', status: 'PENDING', createdAt: '1' },
    ],
    settings: { maintenanceMode: false, allowRegistrations: true, requireVerificationReview: true, allowAlumniBadges: true, systemVersion: '1', lastUpdated: '1' },
  }));
  server = spawn(process.execPath, ['--import', 'tsx', 'server.ts', '--production'], {
    cwd: root, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: data, TRUST_PROXY: '1', GEMINI_API_KEY: '' }, stdio: 'inherit',
  });
  for (let i = 0; i < 100; i += 1) {
    try { await fetch(base); return; } catch { await new Promise((r) => setTimeout(r, 150)); }
  }
  throw new Error('The server did not start.');
});
after(() => {
  server?.kill();
  rmSync(data, { recursive: true, force: true });
  if (madeDist) rmSync(path.join(root, 'dist'), { recursive: true, force: true });
});

test('old doors are gone', async () => {
  const paths = [
    ['POST', '/api/admin/auth/forgot-password'], ['POST', '/api/admin/auth/reset-password'], ['POST', '/api/auth/register-internal'],
    ['POST', '/api/auth/login-internal'], ['POST', '/api/auth/update-profile'], ['GET', '/api/auth/storage-receipt/boss@example.com'],
    ['GET', '/api/auth/recent-account-openings'], ['GET', '/api/auth/check-availability?email=boss@example.com'], ['GET', '/api/connections/my?userId=boss'],
    ['POST', '/api/connections/request'], ['GET', '/api/mentorship/my?userId=boss'], ['POST', '/api/admin/verifications/submit'],
  ];
  for (const [method, url] of paths) {
    const { status } = await call(method, url, { body: method === 'POST' ? { email: 'boss@example.com', userId: 'boss' } : undefined });
    assert.equal(status, 404, url);
  }
});

test('every admin route refuses visitors', async () => {
  const source = readFileSync(path.join(root, 'server.ts'), 'utf8');
  const open = new Set(['/api/admin/request-options', '/api/admin/auth/login', '/api/admin/auth/firebase-login', '/api/admin/applications/co-admin', '/api/admin/applications/institution', '/api/news/live', '/api/universities/custom', '/api/ai-news-bot/status', '/api/profile-picture-defaults']);
  const routes = [...source.matchAll(/app\.(get|post|put|delete)\('(\/api\/[^']+)'/g)].map((m) => [m[1].toUpperCase(), m[2]]);
  assert.ok(routes.length > 20);
  for (const [method, url] of routes.filter(([, u]) => !open.has(u))) {
    const { status } = await call(method, url.replace(':id', 'x'), { body: method === 'GET' ? undefined : {} });
    assert.equal(status, 401, `${method} ${url}`);
  }
});

test('source files and databases are never served', async () => {
  for (const url of ['/admin-database.json', '/data/admin-database.json', '/server.ts', '/.env', '/firestore.rules', '/..%2fserver.ts']) {
    const { text } = await call('GET', url);
    assert.doesNotMatch(text, /passwordHash|SUPER_ADMIN|express\(/, url);
  }
});

test('pages carry protective headers', async () => {
  const { headers } = await call('GET', '/');
  assert.match(headers.get('content-security-policy'), /script-src 'self' https:\/\/apis\.google\.com;/);
  assert.match(headers.get('content-security-policy'), /object-src 'none'/);
  assert.match(headers.get('strict-transport-security'), /max-age/);
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.equal(headers.get('x-powered-by'), null);
});

test('password guessing stops, and the right password does not open a locked account', async () => {
  const guess = (password) => call('POST', '/api/admin/auth/login', { ip: '10.1.1.1', body: { email: 'locked@example.com', password } });
  for (let i = 0; i < 5; i += 1) assert.equal((await guess('wrong')).status, 401);
  assert.equal((await guess('wrong')).status, 429);
  assert.equal((await guess('locked-password-1')).status, 429);
});

test('unknown people, wrong passwords and accounts without a password look the same', async () => {
  const answers = await Promise.all(['ghost@example.com', 'boss@example.com', 'nopass@example.com'].map((email, i) =>
    call('POST', '/api/admin/auth/login', { ip: `10.2.0.${i}`, body: { email, password: '' + i + 'aaa' } })));
  assert.deepEqual(answers.map((a) => a.status), [401, 401, 401]);
  assert.equal(new Set(answers.map((a) => a.text)).size, 1);
});

test('a smaller administrator cannot reach the owner’s powers', async () => {
  const { token } = (await login('helper', '10.3.0.1')).json;
  assert.ok(token);
  const as = (method, url, body) => call(method, url, { token, body });
  assert.equal((await as('POST', '/api/admin/users', { name: 'Me', email: 'me@example.com', role: 'SUPER_ADMIN' })).status, 403);
  assert.equal((await as('POST', '/api/admin/users/helper/role', { role: 'SUPER_ADMIN' })).status, 403);
  assert.equal((await as('POST', '/api/admin/users/boss/status', { status: 'SUSPENDED' })).status, 403);
  assert.equal((await as('DELETE', '/api/admin/users/fired')).status, 403);
  assert.equal((await as('POST', '/api/admin/settings', { maintenanceMode: true })).status, 403);
  assert.equal((await as('POST', '/api/admin/applications/co/review', { decision: 'APPROVED' })).status, 403);
  // Approving a small role for a Super Admin's address used to demote them.
  assert.equal((await as('POST', '/api/admin/applications/takeover/review', { decision: 'APPROVED' })).status, 409);
});

test('no password hash ever leaves the server, and removed people are signed out at once', async () => {
  const { token } = (await login('boss', '10.4.0.1')).json;
  const fired = (await login('fired', '10.4.0.2')).json.token;
  const list = await call('GET', '/api/admin/users', { token });
  assert.equal(list.json.count, 6);
  assert.doesNotMatch(list.text, /passwordHash|firebaseUid/);
  assert.equal((await call('GET', '/api/admin/stats', { token: fired })).status, 200);
  assert.equal((await call('POST', '/api/admin/users/fired/status', { token, body: { status: 'SUSPENDED' } })).status, 200);
  assert.equal((await call('GET', '/api/admin/stats', { token: fired })).status, 401);
  assert.equal((await call('POST', '/api/admin/users/boss/status', { token, body: { status: 'SUSPENDED' } })).status, 409);
});

test('approving a co-admin works only with a proven account, and gives no password', async () => {
  const { token } = (await login('boss', '10.5.0.1')).json;
  assert.equal((await call('POST', '/api/admin/applications/unproven/review', { token, body: { decision: 'APPROVED' } })).status, 409);
  assert.equal((await call('POST', '/api/admin/applications/co/review', { token, body: { decision: 'APPROVED' } })).status, 200);
  const stored = JSON.parse(readFileSync(path.join(data, 'admin-database.json'), 'utf8')).users.find((u) => u.email === 'new@example.com');
  assert.equal(stored.role, 'CO_ADMIN');
  assert.equal(stored.passwordHash, '');
  assert.equal(stored.firebaseUid, 'u-new');
});

test('unsafe links, names and unknown settings are refused', async () => {
  const { token } = (await login('boss', '10.6.0.1')).json;
  const put = (url, body) => call('PUT', url, { token, body });
  assert.equal((await put('/api/admin/universities/u1/logo', { logoUrl: 'javascript:alert(1)' })).status, 400);
  assert.equal((await put('/api/admin/universities/__proto__/logo', { logoUrl: 'https://a.example/x.png' })).status, 400);
  assert.equal((await put('/api/admin/universities/u1', { name: 'X', website: 'javascript:alert(1)' })).status, 400);
  assert.equal((await put('/api/admin/universities/u1', { name: 'X', website: 'https://x.example' })).status, 200);
  const settings = await call('POST', '/api/admin/settings', { token, body: { systemVersion: 'hacked', evil: true, allowAlumniBadges: false } });
  assert.equal(settings.json.settings.systemVersion, '1');
  assert.equal(settings.json.settings.evil, undefined);
  assert.equal(settings.json.settings.allowAlumniBadges, false);
});

test('broken and oversized requests get a plain answer', async () => {
  const bad = await fetch(`${base}/api/admin/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(bad.status, 400);
  assert.doesNotMatch(await bad.text(), /node_modules|at /);
  const big = await call('POST', '/api/admin/auth/login', { body: { email: 'a'.repeat(1_200_000) } });
  assert.equal(big.status, 413);
  assert.equal((await call('POST', '/api/admin/auth/login', { body: { email: { $gt: '' }, password: ['x'] } })).status, 400);
});

test('one address cannot flood the server', async () => {
  const answers = await Promise.all(Array.from({ length: 320 }, () => call('GET', '/api/ai-news-bot/status', { ip: '10.9.9.9' })));
  assert.ok(answers.some((a) => a.status === 429));
  assert.equal((await call('GET', '/api/ai-news-bot/status', { ip: '10.9.9.8' })).status, 200);
});
