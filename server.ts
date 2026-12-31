import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import { getHeadlines } from './newsFeed';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
// Production is `npm start`. Only `npm run dev` serves source files through Vite.
const IS_PRODUCTION = process.env.NODE_ENV === 'production' || process.argv.includes('--production');

app.disable('x-powered-by');
// How many proxies sit in front of the server. Without this, anyone could fake their IP address
// with an X-Forwarded-For header and walk around the login and rate limits.
const TRUST_PROXY = Number(process.env.TRUST_PROXY ?? (IS_PRODUCTION ? 1 : 0));
app.set('trust proxy', Number.isInteger(TRUST_PROXY) && TRUST_PROXY >= 0 ? TRUST_PROXY : 0);

const FIREBASE_CONFIG = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8')) as {
      apiKey?: string;
      authDomain?: string;
    };
  } catch {
    return {};
  }
})();

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' https://apis.google.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://*.googleapis.com https://apis.google.com",
  `frame-src https://${process.env.FIREBASE_AUTH_DOMAIN || FIREBASE_CONFIG.authDomain || 'accounts.google.com'} https://accounts.google.com`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  // Google sign-in opens a popup that must be able to talk back to the page.
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (IS_PRODUCTION) {
    res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  }
  if (req.path.startsWith('/api/')) {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

/** Fixed-window request limit per client address. */
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(name: string, max: number, windowMs: number): express.RequestHandler {
  return (req, res, next) => {
    const key = `${name}:${getClientIp(req)}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'Too many requests. Please wait a little and try again.' });
    }
    return next();
  };
}

// The host asks this to know the site is up.
app.get('/healthz', (_req, res) => res.json({ ok: true }));

app.use('/api/', rateLimit('api', 300, 60 * 1000));
app.use(express.json({ limit: '1mb' }));

interface FirebaseIdentity {
  uid: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

/**
 * Asks Google who owns an ID token. Returns null when the token is not valid for this project.
 * Throws when Google cannot be reached, so callers never mistake an outage for a sign-in.
 */
async function verifyFirebaseToken(idToken: unknown): Promise<FirebaseIdentity | null> {
  if (typeof idToken !== 'string' || idToken.length < 20 || idToken.length > 5000) return null;
  const apiKey = getFirebaseApiKey();
  if (!apiKey) throw new Error('Firebase is not configured.');
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
      signal: AbortSignal.timeout(10_000),
    }
  );
  if (response.status >= 500) throw new Error('Firebase is unavailable.');
  const data = (await response.json()) as { users?: Array<Record<string, unknown>> };
  const user = Array.isArray(data.users) ? data.users[0] : undefined;
  if (!response.ok || !user?.localId || user.disabled === true) return null;
  return {
    uid: String(user.localId),
    email: String(user.email || '').trim().toLowerCase(),
    name: String(user.displayName || '').trim().slice(0, 120),
    emailVerified: user.emailVerified === true,
  };
}

function bearerToken(req: express.Request): string {
  const header = req.headers.authorization;
  return header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
}

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
/** Pictures may come from the site itself, an HTTPS address, or an embedded image. */
const isSafeImageUrl = (value: string) =>
  /^(https:\/\/|\/(?!\/)|data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,)/i.test(value);

// In-memory bot metadata tracker (persisted between requests)
let botState = {
  active: true,
  lastScanAt: new Date().toISOString(),
  nextRotationAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  cycleCount: 1,
  totalGenerated: 0,
};

// Rate-limit & quota cooldown tracker to prevent repeated failed calls when quota is exhausted
let quotaCooldownUntil = 0;

// University & Department catalogues for comprehensive multi-institution coverage
const UNIVERSITIES = [
  'Bangladesh University of Engineering & Technology',
  'University of Dhaka',
  'North South University',
  'BRAC University',
  'Shahjalal University of Science & Technology',
  'Jahangirnagar University',
  'University of Rajshahi',
  'University of Chittagong',
  'Rajshahi University of Engineering & Technology',
  'Khulna University of Engineering & Technology',
  'Chittagong University of Engineering & Technology',
  'Dhaka University of Engineering & Technology',
  'Independent University, Bangladesh',
  'East West University',
  'United International University',
  'American International University-Bangladesh',
  'Ahsanullah University of Science and Technology',
  'Daffodil International University',
  'Bangladesh University of Professionals',
  'Bangladesh University of Textiles',
  'Sher-e-Bangla Agricultural University',
  'Bangladesh Agricultural University',
  'Islamic University of Technology (IUT), Gazipur',
  'Khulna University',
  'Jagannath University',
  'Comilla University',
  'Patuakhali Science And Technology University',
  'Noakhali Science & Technology University',
  'Jashore University of Science & Technology',
  'Begum Rokeya University, Rangpur',
  'University of Liberal Arts Bangladesh',
  'Asian University for Women',
];

const DEPARTMENTS = [
  'Computer Science & Engineering',
  'Electrical & Electronic Engineering',
  'Business Administration',
  'Economics',
  'Pharmacy',
  'Civil Engineering',
  'Mechanical Engineering',
  'Biotechnology & Genetic Engineering',
  'Architecture',
  'Law & Justice',
  'Software Engineering',
  'Information & Communication Technology',
  'Data Science',
  'Industrial & Production Engineering',
  'Textile Engineering',
  'Physics',
  'Chemistry',
  'Mathematics',
  'Statistics',
  'Biochemistry & Molecular Biology',
  'Microbiology',
  'Accounting',
  'Finance',
  'Marketing',
  'Management Information Systems',
  'English',
  'Public Administration',
  'International Relations',
  'Environmental Science',
  'Agricultural Engineering',
  'Food Engineering & Technology',
  'Aerospace & Aviation Engineering',
];

// No fabricated news fallback. If live verification fails, return no articles.
function generateCuratedNews(_params: {
  focusType?: string; university?: string; department?: string; forceHotTopic?: boolean;
}) { return null; }

// Reusable function to generate news with Gemini 3.8 Flash web browsing or curated fallback
async function generateArticlesWithAi(params: {
  focusType?: string;
  university?: string;
  department?: string;
  forceHotTopic?: boolean;
  count?: number;
}) {
  const { focusType, university, department, forceHotTopic, count = 2 } = params;
  const generatedArticles: any[] = [];
  const now = new Date();
  const tenDaysLater = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000).toISOString();

  const apiKey = process.env.GEMINI_API_KEY;
  const isCooldownActive = Date.now() < quotaCooldownUntil;

  if (apiKey && !isCooldownActive) {
    try {
      const ai = new GoogleGenAI();
      const targetUni = university || '';
      const targetDept = department || '';

      const prompt = `You are a strict fact-checking university news assistant.
Never invent people, awards, funding, student/alumni achievements, departments, statistics, URLs, or institutions.
Only return an article when the claim is supported by a source found through web search.
Every article must include a real sourceUrl that was actually consulted.
If the source cannot verify the university/department/claim, omit the article.
Target University: ${targetUni || 'verified universities'}
Target Department: ${targetDept || 'verified departments'}
Focus: ${focusType || 'verified university news'}
Return ONLY a JSON array using the existing schema. Do not fabricate fallback content.
`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const text = response.text || '';
      const jsonMatch = text.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        for (const item of parsed) {
          // Without a real web source the claim cannot be checked, so the story is dropped.
          if (!item || !isText(item.title, 300) || !/^https:\/\//i.test(String(item.sourceUrl || ''))) continue;
          generatedArticles.push({
            id: `ai-news-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
            title: item.title,
            summary: item.summary,
            content: item.content,
            category: item.category || 'Alumni special achievements',
            university: item.university || targetUni,
            department: item.department || targetDept,
            imageUrl:
              'https://images.unsplash.com/photo-1523240795612-9a054b0db644?w=800&auto=format&fit=crop&q=80',
            authorId: 'ai-news-bot',
            authorName: 'AI Intelligence Wire Bot',
            status: 'PUBLISHED',
            featured: !!item.isHotTopic,
            trending: !!item.isHotTopic,
            views: 0,
            isHotTopic: !!item.isHotTopic,
            hotTopicReason: item.hotTopicReason || (item.isHotTopic ? 'Breaking alumni achievement' : ''),
            alumniPrizeName: item.alumniPrizeName || '',
            sourceUrl: item.sourceUrl || '',
            sourceName: item.sourceName || '',
            isAiGenerated: true,
            isPermanent: false,
            expiresAt: tenDaysLater,
            createdAt: now.toISOString(),
            publishedAt: now.toISOString(),
          });
        }
      }
    } catch (geminiErr: any) {
      const errStr = String(geminiErr?.message || '') + ' ' + String(geminiErr?.status || '');
      const isQuotaExceeded =
        geminiErr?.status === 'RESOURCE_EXHAUSTED' ||
        geminiErr?.code === 429 ||
        errStr.includes('429') ||
        errStr.includes('RESOURCE_EXHAUSTED') ||
        errStr.includes('quota');

      if (isQuotaExceeded) {
        quotaCooldownUntil = Date.now() + 15 * 60 * 1000;
        console.log('[AI News Bot] Gemini quota limit reached. Seamlessly serving verified AI curated wire generation.');
      } else {
        console.log('[AI News Bot] Gemini service currently unavailable. Serving curated intelligence fallback.');
      }
    }
  }

  // If live verification did not produce articles, return an empty result rather than inventing content.
  if (generatedArticles.length === 0) return [];

  // Update bot state
  botState.lastScanAt = now.toISOString();
  botState.totalGenerated += generatedArticles.length;

  return generatedArticles;
}

// Route 1: Trigger AI Bot Live Web Scan & Generation
app.post('/api/ai-news-bot/generate', requireAdminAuth, rateLimit('ai', 10, 60 * 60 * 1000), async (req, res) => {
  try {
    const body = req.body || {};
    const short = (value: unknown) => (isText(value, 200) ? value : undefined);
    const focusType = short(body.focusType);
    const university = short(body.university);
    const department = short(body.department);
    const forceHotTopic = body.forceHotTopic === true;
    const count = Math.min(5, Math.max(1, Number(body.count) || 2));
    const articles = await generateArticlesWithAi({
      focusType,
      university,
      department,
      forceHotTopic,
      count,
    });

    res.json({
      success: true,
      articles,
      botState,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('Error in /api/ai-news-bot/generate:', err);
    res.status(500).json({ error: 'Could not search for news right now.' });
  }
});

// Route 2: 24-Hour Automated Rotation Cycle Trigger
app.post('/api/ai-news-bot/rotate', requireAdminAuth, rateLimit('ai', 10, 60 * 60 * 1000), async (req, res) => {
  try {
    const now = new Date();
    botState.cycleCount += 1;
    botState.lastScanAt = now.toISOString();
    botState.nextRotationAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

    // Pick 3 diverse institutions and departments for the new 24h cycle
    const batchArticles: any[] = [];
    const targetCount = 3;

    // Pick randomized distinct universities
    const shuffledUnis = [...UNIVERSITIES].sort(() => 0.5 - Math.random()).slice(0, targetCount);
    const shuffledDepts = [...DEPARTMENTS].sort(() => 0.5 - Math.random()).slice(0, targetCount);

    for (let i = 0; i < targetCount; i++) {
      const generated = await generateArticlesWithAi({
        university: shuffledUnis[i],
        department: shuffledDepts[i],
        forceHotTopic: i === 0, // Ensure at least 1 instant hot topic
        focusType: 'Alumni special achievements, prize winnings, and international research',
        count: 1,
      });
      batchArticles.push(...generated);
    }

    res.json({
      success: true,
      cycleCount: botState.cycleCount,
      articles: batchArticles,
      botState,
      nextRotationAt: botState.nextRotationAt,
      timestamp: now.toISOString(),
    });
  } catch (err: any) {
    console.error('Error during 24h rotation cycle:', err);
    res.status(500).json({ error: 'Could not search for news right now.' });
  }
});

// Route 3: Bot Status & Rotation Schedule
app.get('/api/ai-news-bot/status', (_req, res) => {
  const isRotationDue = new Date().getTime() >= new Date(botState.nextRotationAt).getTime();
  res.json({
    ...botState,
    uptime: process.uptime(),
    rotationIntervalHours: 24,
    expirationDays: 10,
    isRotationDue,
    timestamp: new Date().toISOString(),
  });
});

// ==========================================
// SECURE ADMIN ROLE-BASED ACCESS CONTROL (RBAC) & SESSION ENGINE
// ==========================================

export type AdminRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN' | 'CO_ADMIN' | 'UNIVERSITY_ADMIN' | 'DEPARTMENT_ADMIN' | 'STUDENT' | 'ALUMNI';

export interface AdminUser {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: AdminRole;
  status: 'APPROVED' | 'PENDING' | 'REJECTED' | 'SUSPENDED';
  university?: string;
  department?: string;
  assignedUniversity?: string;
  assignedDepartment?: string;
  universityId?: string;
  departmentId?: string;
  firebaseUid?: string;
  profileType?: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface AdminSession {
  token: string;
  userId: string;
  email: string;
  name: string;
  role: AdminRole;
  createdAt: number;
  expiresAt: number;
  lastActivityAt: number;
  ip: string;
}

export interface AdminAuditLog {
  id: string;
  timestamp: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  ip?: string;
}

export interface AdminSettings {
  maintenanceMode: boolean;
  allowRegistrations: boolean;
  requireVerificationReview: boolean;
  allowAlumniBadges: boolean;
  defaultProfilePictures?: Array<{ id: string; name: string; url: string }>;
  systemVersion: string;
  lastUpdated: string;
}

interface AdminAccessApplication {
  id: string;
  type: 'CO_ADMIN' | 'UNIVERSITY_ADMIN' | 'DEPARTMENT_ADMIN';
  requestedRole?: 'CO_ADMIN' | 'UNIVERSITY_ADMIN' | 'DEPARTMENT_ADMIN';
  name: string;
  email: string;
  firebaseUid?: string;
  userId?: string;
  universityId?: string;
  university?: string;
  departmentId?: string | null;
  department?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewerNote?: string;
}

interface AdminStoreData {
  users: AdminUser[];
  auditLogs: AdminAuditLog[];
  settings: AdminSettings;
  adminApplications: AdminAccessApplication[];
}

// Password hashing with cryptographic salt and scrypt
function hashPassword(password: string, salt = crypto.randomBytes(16).toString('hex')): string {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  try {
    const [salt, key] = stored.split(':');
    if (!salt || !key) return false;
    const keyBuffer = Buffer.from(key, 'hex');
    const derivedKey = crypto.scryptSync(password, salt, 64);
    return crypto.timingSafeEqual(keyBuffer, derivedKey);
  } catch {
    return false;
  }
}

function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

// Administrator accounts and server settings live outside the code, in a folder git ignores.
// On a host, point DATA_DIR at a persistent disk.
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
const ADMIN_DB_PATH = path.join(DATA_DIR, 'admin-database.json');

/** Writes to a temporary file first, so a crash halfway cannot leave a broken database. */
function writeJsonFile(filePath: string, data: unknown) {
  const temporary = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(temporary, filePath);
}

// The site owner. Every one of these addresses must also be verified by Google before it gives access.
const SUPER_ADMIN_EMAILS = (process.env.SUPER_ADMIN_EMAIL
  ? process.env.SUPER_ADMIN_EMAIL.split(',')
  : ['nahianalmubin2006@gmail.com', 'nahianalmubin212528@gmail.com', 'nahianalmubin2@gmail.com']
)
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

function newSuperAdmin(email: string): AdminUser {
  const now = new Date().toISOString();
  return {
    id: 'usr-' + crypto.randomBytes(12).toString('hex'),
    email,
    // No password: owners sign in through Firebase. A server password is optional.
    passwordHash: email === SUPER_ADMIN_EMAILS[0] ? process.env.SUPER_ADMIN_PASSWORD_HASH || '' : '',
    name: 'Nahian Al Mubin',
    role: 'SUPER_ADMIN',
    status: 'APPROVED',
    profileType: 'Super Admin',
    createdAt: now,
    updatedAt: now,
  };
}

function initDefaultAdminStore(): AdminStoreData {
  return {
    users: SUPER_ADMIN_EMAILS.map(newSuperAdmin),
    auditLogs: [],
    adminApplications: [],
    settings: {
      maintenanceMode: false,
      allowRegistrations: true,
      requireVerificationReview: true,
      allowAlumniBadges: true,
      defaultProfilePictures: [],
      systemVersion: '3.0.0',
      lastUpdated: new Date().toISOString(),
    },
  };
}

function loadAdminStore(): AdminStoreData {
  if (!fs.existsSync(ADMIN_DB_PATH)) {
    const fresh = initDefaultAdminStore();
    writeJsonFile(ADMIN_DB_PATH, fresh);
    return fresh;
  }
  // A damaged file stops the server. Quietly starting over would drop every administrator.
  const stored = JSON.parse(fs.readFileSync(ADMIN_DB_PATH, 'utf8')) as AdminStoreData;
  if (!Array.isArray(stored.users)) throw new Error(`${ADMIN_DB_PATH} is not a valid administrator database.`);
  if (!Array.isArray(stored.auditLogs)) stored.auditLogs = [];
  if (!Array.isArray(stored.adminApplications)) stored.adminApplications = [];
  return stored;
}

const adminStore: AdminStoreData = loadAdminStore();

function persistAdminStore() {
  try {
    writeJsonFile(ADMIN_DB_PATH, adminStore);
  } catch (err) {
    console.error('Failed to write admin-database.json:', err);
  }
}

// ------------------------------------------
// CUSTOM UNIVERSITY & DEPARTMENT STORE
// ------------------------------------------
const CUSTOM_UNI_SEED_PATH = path.resolve(__dirname, 'university-custom-data.json');
const CUSTOM_UNI_PATH = path.join(DATA_DIR, 'university-custom-data.json');

interface CustomDepartmentItem {
  id: string;
  name: string;
  university: string;
  group: string;
  faculty?: string;
  status?: string;
  logoUrl?: string;
  description?: string;
  updatedAt?: string;
}

interface CustomUniversityStore {
  logos: Record<string, string>;
  departments: Record<string, string[]>;
  customUniversities: Array<{
    id: string;
    name: string;
    shortName?: string;
    type?: 'Public' | 'Private' | 'International';
    location: string;
    logoUrl?: string;
    website?: string;
    departments: string[];
    description?: string;
    createdAt: string;
  }>;
  customDepartments?: CustomDepartmentItem[];
}

let customUniStore: CustomUniversityStore = (() => {
  try {
    const source = fs.existsSync(CUSTOM_UNI_PATH) ? CUSTOM_UNI_PATH : CUSTOM_UNI_SEED_PATH;
    if (fs.existsSync(source)) return JSON.parse(fs.readFileSync(source, 'utf-8'));
  } catch (e) {
    console.error('Could not read the saved university changes:', e);
  }
  return { logos: {}, departments: {}, customUniversities: [], customDepartments: [] };
})();

// Normalize older custom catalog files before any scoped route accesses them.
if (!customUniStore.logos) customUniStore.logos = {};
if (!customUniStore.departments) customUniStore.departments = {};
if (!Array.isArray(customUniStore.customUniversities)) customUniStore.customUniversities = [];
customUniStore.customUniversities.forEach((university) => {
  if (!Array.isArray(university.departments)) university.departments = [];
});
if (!Array.isArray(customUniStore.customDepartments)) customUniStore.customDepartments = [];

function persistCustomUniStore() {
  try {
    writeJsonFile(CUSTOM_UNI_PATH, customUniStore);
  } catch (e) {
    console.error('Failed to write university-custom-data.json:', e);
  }
}

// Active session store in memory
const activeAdminSessions = new Map<string, AdminSession>();
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours without activity
const SESSION_MAX_MS = 12 * 60 * 60 * 1000; // sign in again at least twice a day
const ADMIN_ROLES: AdminRole[] = ['ADMIN', 'SUPER_ADMIN', 'CO_ADMIN', 'UNIVERSITY_ADMIN', 'DEPARTMENT_ADMIN'];

function endSessionsOf(userId: string, exceptToken = '') {
  for (const [token, session] of activeAdminSessions) {
    if (session.userId === userId && token !== exceptToken) activeAdminSessions.delete(token);
  }
}

// Rate limiting & lockout tracker: max 5 failed attempts per IP or Email in 15 mins
interface RateLimitRecord {
  attempts: number;
  lockedUntil: number;
  firstAt: number;
}
const loginAttempts = new Map<string, RateLimitRecord>();

function getClientIp(req: express.Request): string {
  // Every request to a Render service comes through Cloudflare, which always sets this header itself.
  // Counting proxies there would give all visitors one shared address, and one shared rate limit.
  const visitor = process.env.RENDER === 'true' ? req.headers['cf-connecting-ip'] : undefined;
  return (typeof visitor === 'string' && visitor ? visitor : req.ip || req.socket.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}

// Guessing is limited three ways: per account from one address, per address, and per account overall.
const LOGIN_LIMITS: Array<[(ip: string, email: string) => string, number]> = [
  [(ip, email) => `pair:${ip}:${email}`, 5],
  [(ip) => `ip:${ip}`, 30],
  [(_ip, email) => `email:${email}`, 30],
];
const LOCKOUT_MS = 15 * 60 * 1000;

function isRateLimited(ip: string, email: string): boolean {
  const now = Date.now();
  return LOGIN_LIMITS.some(([key]) => (loginAttempts.get(key(ip, email))?.lockedUntil || 0) > now);
}

function recordFailedLogin(ip: string, email: string) {
  const now = Date.now();
  LOGIN_LIMITS.forEach(([key, max]) => {
    const id = key(ip, email);
    const previous = loginAttempts.get(id);
    const record =
      previous && now - previous.firstAt < LOCKOUT_MS ? previous : { attempts: 0, lockedUntil: 0, firstAt: now };
    record.attempts += 1;
    if (record.attempts >= max) record.lockedUntil = now + LOCKOUT_MS;
    loginAttempts.set(id, record);
  });
}

function resetFailedLogin(ip: string, email: string) {
  loginAttempts.delete(`pair:${ip}:${email}`);
}

function recordAuditLog(log: Omit<AdminAuditLog, 'id' | 'timestamp'>) {
  const item: AdminAuditLog = {
    id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...log,
  };
  adminStore.auditLogs.unshift(item);
  if (adminStore.auditLogs.length > 500) {
    adminStore.auditLogs.pop();
  }
  persistAdminStore();
  return item;
}

// Validate any approved admin session. Institution admins use this only for
// session introspection; central-management APIs use requireAdminAuth.
interface AdminRequest extends express.Request {
  adminUser?: AdminUser;
  adminSession?: AdminSession;
}

function requireAnyAdminAuth(req: AdminRequest, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Admin authentication token required.' });
  }
  const token = authHeader.substring(7).trim();
  const session = activeAdminSessions.get(token);
  if (!session) return res.status(401).json({ error: 'Unauthorized: Session invalid or expired.' });
  if (Date.now() > session.expiresAt || Date.now() - session.createdAt > SESSION_MAX_MS) {
    activeAdminSessions.delete(token);
    return res.status(401).json({ error: 'Unauthorized: Session has expired. Please log in again.' });
  }
  const user = adminStore.users.find((u) => u.id === session.userId);
  if (!user || user.status !== 'APPROVED' || !['ADMIN', 'SUPER_ADMIN', 'CO_ADMIN', 'UNIVERSITY_ADMIN', 'DEPARTMENT_ADMIN'].includes(user.role)) {
    activeAdminSessions.delete(token);
    return res.status(401).json({ error: 'Unauthorized: Admin assignment is not active.' });
  }
  session.lastActivityAt = Date.now();
  session.expiresAt = Date.now() + SESSION_TTL_MS;
  req.adminUser = user;
  req.adminSession = session;
  next();
}

// Institution-scoped roles are intentionally excluded from central management APIs.
function requireAdminAuth(req: AdminRequest, res: express.Response, next: express.NextFunction) {
  requireAnyAdminAuth(req, res, () => {
    if (!['ADMIN', 'SUPER_ADMIN', 'CO_ADMIN'].includes(req.adminUser?.role || '')) {
      return res.status(403).json({ error: 'Forbidden: Central administrator authorization required.' });
    }
    next();
  });
}

// Middleware: Require Super Admin Role
function requireSuperAdmin(req: AdminRequest, res: express.Response, next: express.NextFunction) {
  requireAdminAuth(req, res, () => {
    if (req.adminUser?.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ error: 'Forbidden: Super Admin authorization required for this action.' });
    }
    next();
  });
}

// ------------------------------------------
// ADMIN AUTHENTICATION ROUTES
// ------------------------------------------

// ------------------------------------------
// ADMIN ACCESS APPLICATIONS (Phases 2-4)
// ------------------------------------------

function normalizedScope(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLocaleLowerCase() : '';
}

function institutionUniversity(admin: AdminUser): string {
  return String(admin.assignedUniversity || admin.university || '').trim();
}

function institutionDepartment(admin: AdminUser): string {
  return String(admin.assignedDepartment || admin.department || '').trim();
}

function sameInstitution(left: unknown, right: unknown): boolean {
  return normalizedScope(left) !== '' && normalizedScope(left) === normalizedScope(right);
}

function isInstitutionAdminRole(role: unknown): role is 'UNIVERSITY_ADMIN' | 'DEPARTMENT_ADMIN' {
  return role === 'UNIVERSITY_ADMIN' || role === 'DEPARTMENT_ADMIN';
}

function getFirebaseApiKey(): string {
  return (process.env.FIREBASE_API_KEY || FIREBASE_CONFIG.apiKey || '').trim();
}

interface AuthoritativeUniversity {
  id: string;
  name: string;
  type: string;
  shortName?: string;
}

interface AuthoritativeDepartment {
  id: string;
  name: string;
  universityId: string;
  universityName: string;
  group?: string;
}

function getAuthoritativeCatalog(): { universities: AuthoritativeUniversity[]; departments: AuthoritativeDepartment[] } {
  let baseUnis: AuthoritativeUniversity[] = [];
  let baseDepts: AuthoritativeDepartment[] = [];

  try {
    const catalogPath = path.resolve(__dirname, 'src/data/directoryCatalog.json');
    if (fs.existsSync(catalogPath)) {
      const raw = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
      baseUnis = raw.universities || [];
      baseDepts = raw.departments || [];
    }
  } catch (e) {}

  const uniMap = new Map<string, AuthoritativeUniversity>();
  for (const u of baseUnis) {
    uniMap.set(u.id, u);
    uniMap.set(u.name.toLowerCase(), u);
  }

  // Merge custom universities
  for (const cu of customUniStore.customUniversities || []) {
    const uni: AuthoritativeUniversity = {
      id: cu.id,
      name: cu.name,
      type: cu.type || 'Public',
      shortName: cu.shortName || '',
    };
    uniMap.set(cu.id, uni);
    uniMap.set(cu.name.toLowerCase(), uni);
  }

  const deptMap = new Map<string, AuthoritativeDepartment>();
  for (const d of baseDepts) {
    deptMap.set(d.id, d);
  }

  // Merge custom departments
  for (const cd of customUniStore.customDepartments || []) {
    const matchedUni = uniMap.get(cd.university.toLowerCase()) || Array.from(uniMap.values()).find((u) => sameInstitution(u.name, cd.university));
    const uniId = matchedUni?.id || ('uni-' + encodeURIComponent(cd.university.toLowerCase().replace(/[^a-z0-9]/g, '-')));
    const dept: AuthoritativeDepartment = {
      id: cd.id,
      name: cd.name,
      universityId: uniId,
      universityName: matchedUni?.name || cd.university,
      group: cd.group || 'General',
    };
    deptMap.set(cd.id, dept);
  }

  // Merge custom departments from customUniStore.departments dictionary
  if (customUniStore.departments) {
    for (const [uniName, deptNames] of Object.entries(customUniStore.departments)) {
      if (Array.isArray(deptNames)) {
        const matchedUni = Array.from(uniMap.values()).find((u) => sameInstitution(u.name, uniName));
        const uniId = matchedUni?.id || ('uni-' + encodeURIComponent(uniName.toLowerCase().replace(/[^a-z0-9]/g, '-')));
        for (const name of deptNames) {
          const deptId = 'dept-' + encodeURIComponent((uniName + '-' + name).toLowerCase().replace(/[^a-z0-9]/g, '-'));
          if (!deptMap.has(deptId)) {
            deptMap.set(deptId, {
              id: deptId,
              name,
              universityId: uniId,
              universityName: matchedUni?.name || uniName,
              group: 'General',
            });
          }
        }
      }
    }
  }

  const distinctUnis = Array.from(new Set(Array.from(uniMap.values()).map((u) => u.id)))
    .map((id) => Array.from(uniMap.values()).find((u) => u.id === id)!)
    .sort((a, b) => a.name.localeCompare(b.name));

  const distinctDepts = Array.from(deptMap.values()).sort((a, b) => a.name.localeCompare(b.name));

  return {
    universities: distinctUnis,
    departments: distinctDepts,
  };
}

function publicApplication(application: AdminAccessApplication) {
  const { firebaseUid, userId, ...safe } = application;
  return safe;
}

// GET /api/admin/request-options - Dynamic database options for University & Department requests
app.get('/api/admin/request-options', (_req, res) => {
  const catalog = getAuthoritativeCatalog();
  return res.json({
    success: true,
    universities: catalog.universities,
    departments: catalog.departments,
  });
});

// GET /api/admin/applications/my-requests - Returns the authenticated user's submitted requests
app.get('/api/admin/applications/my-requests', async (req, res) => {
  try {
    const identity = await verifyFirebaseToken(bearerToken(req));
    if (!identity) return res.status(401).json({ error: 'Please sign in again.' });
    // The email only counts once Google has confirmed who owns it.
    const requests = adminStore.adminApplications
      .filter((app) => app.firebaseUid === identity.uid || (identity.emailVerified && app.email === identity.email))
      .map(publicApplication);
    return res.json({ success: true, requests });
  } catch (err) {
    return res.status(503).json({ error: 'Could not check your sign-in right now.' });
  }
});

// Co-admin application. The applicant proves they own the address by being signed in; no password is stored.
app.post('/api/admin/applications/co-admin', rateLimit('apply', 10, 60 * 60 * 1000), async (req, res) => {
  let identity: FirebaseIdentity | null;
  try {
    identity = await verifyFirebaseToken(req.body?.idToken);
  } catch {
    return res.status(503).json({ error: 'Could not check your sign-in right now.' });
  }
  if (!identity) return res.status(401).json({ error: 'Sign in to your AlumniSphere account first.' });
  if (!identity.email || !identity.emailVerified) {
    return res.status(403).json({ error: 'Confirm your email address before applying.' });
  }
  const name = isText(req.body?.name, 120) && req.body.name.trim().length >= 2 ? req.body.name.trim() : identity.name;
  if (!name) return res.status(400).json({ error: 'Enter your name.' });
  if (
    adminStore.users.some((user) => user.email === identity!.email) ||
    adminStore.adminApplications.some((item) => item.email === identity!.email && item.type === 'CO_ADMIN' && item.status === 'PENDING')
  ) {
    return res.status(409).json({ error: 'You already have access or a waiting application.' });
  }
  const application: AdminAccessApplication = {
    id: 'admin-app-' + crypto.randomBytes(12).toString('hex'),
    type: 'CO_ADMIN',
    requestedRole: 'CO_ADMIN',
    userId: identity.uid,
    firebaseUid: identity.uid,
    name,
    email: identity.email,
    status: 'PENDING',
    createdAt: new Date().toISOString(),
  };
  adminStore.adminApplications.unshift(application);
  recordAuditLog({
    actorId: identity.uid, actorEmail: identity.email, actorRole: 'PUBLIC',
    action: 'CO_ADMIN_APPLICATION_SUBMITTED', targetType: 'ADMIN_APPLICATION',
    targetId: application.id, details: 'Co-admin application submitted for Super Admin review.',
    ip: getClientIp(req),
  });
  return res.status(202).json({ success: true, status: 'PENDING', message: 'Application submitted. No admin access is granted until approval.' });
});

// Institution requests are bound to the verified identity of an existing Firebase account.
app.post('/api/admin/applications/institution', rateLimit('apply', 10, 60 * 60 * 1000), async (req, res) => {
  const { idToken, requestedRole, universityId, university, departmentId, department } = req.body || {};
  if (typeof idToken !== 'string' || !['UNIVERSITY_ADMIN', 'DEPARTMENT_ADMIN'].includes(requestedRole)) {
    return res.status(400).json({ error: 'A valid Firebase ID token and institution admin role (UNIVERSITY_ADMIN or DEPARTMENT_ADMIN) are required.' });
  }

  let identity: FirebaseIdentity | null;
  try {
    identity = await verifyFirebaseToken(idToken);
  } catch {
    return res.status(503).json({ error: 'Unable to verify Firebase identity right now.' });
  }
  if (!identity) {
    return res.status(401).json({ error: 'Please sign in to your existing Alumni account before requesting admin access.' });
  }
  const { email, uid: firebaseUid } = identity;
  if (!email || !identity.emailVerified) {
    return res.status(403).json({ error: 'Verify the email on your existing Alumni account before requesting admin access.' });
  }

  // Validate University from actual database
  const catalog = getAuthoritativeCatalog();
  const normalizedUniversityId = typeof universityId === 'string' ? universityId.trim() : '';
  const validUni = normalizedUniversityId
    ? catalog.universities.find((u) => u.id === normalizedUniversityId)
    : catalog.universities.find((u) => typeof university === 'string' && sameInstitution(u.name, university));

  if (!validUni) {
    return res.status(400).json({ error: 'Selected university does not exist in the database.' });
  }

  // Validate Department if DEPARTMENT_ADMIN
  let validDept: AuthoritativeDepartment | undefined;
  if (requestedRole === 'DEPARTMENT_ADMIN') {
    if (!departmentId && !department) {
      return res.status(400).json({ error: 'Department selection is required for Department Admin requests.' });
    }
    const normalizedDepartmentId = typeof departmentId === 'string' ? departmentId.trim() : '';
    validDept = normalizedDepartmentId
      ? catalog.departments.find((d) => d.id === normalizedDepartmentId && d.universityId === validUni.id)
      : catalog.departments.find((d) =>
          typeof department === 'string' && sameInstitution(d.name, department) &&
          (d.universityId === validUni.id || sameInstitution(d.universityName, validUni.name))
        );

    if (!validDept) {
      return res.status(400).json({ error: 'Selected department does not exist or does not belong to the selected university.' });
    }
  }

  // Duplicate pending request check for same role and scope
  const isDuplicatePending = (adminStore.adminApplications || []).some((item) => {
    if (item.status !== 'PENDING') return false;
    if (item.userId !== firebaseUid && item.email.toLowerCase() !== email) return false;
    if (item.type !== requestedRole) return false;
    if (item.universityId !== validUni.id && !sameInstitution(item.university, validUni.name)) return false;
    if (requestedRole === 'DEPARTMENT_ADMIN') {
      return (item.departmentId && item.departmentId === validDept?.id) || sameInstitution(item.department, validDept?.name);
    }
    return true;
  });

  if (isDuplicatePending) {
    return res.status(409).json({ error: 'A pending request for this role and institution scope already exists.' });
  }

  // Check if user already holds this admin role and scope
  const hasActiveAssignment = adminStore.users.some((user) => {
    if (user.email.toLowerCase() !== email && user.firebaseUid !== firebaseUid) return false;
    if (!['ADMIN', 'SUPER_ADMIN', 'CO_ADMIN', 'UNIVERSITY_ADMIN', 'DEPARTMENT_ADMIN'].includes(user.role)) return false;
    if (user.status !== 'APPROVED') return false;
    if (user.role === requestedRole && sameInstitution(user.assignedUniversity || user.university, validUni.name)) {
      if (requestedRole === 'DEPARTMENT_ADMIN') {
        return sameInstitution(user.assignedDepartment || user.department, validDept?.name);
      }
      return true;
    }
    return false;
  });

  if (hasActiveAssignment) {
    return res.status(409).json({ error: 'An administrator assignment already exists for this scope on your account.' });
  }

  const application: AdminAccessApplication = {
    id: 'admin-app-' + crypto.randomBytes(12).toString('hex'),
    userId: firebaseUid,
    firebaseUid,
    name: identity.name || email.split('@')[0],
    email,
    type: requestedRole,
    requestedRole,
    universityId: validUni.id,
    university: validUni.name,
    departmentId: validDept ? validDept.id : null,
    department: validDept ? validDept.name : undefined,
    status: 'PENDING',
    createdAt: new Date().toISOString(),
  };

  adminStore.adminApplications!.unshift(application);
  persistAdminStore();

  recordAuditLog({
    actorId: firebaseUid,
    actorEmail: email,
    actorRole: 'USER',
    action: 'INSTITUTION_ADMIN_APPLICATION_SUBMITTED',
    targetType: 'ADMIN_APPLICATION',
    targetId: application.id,
    details: `Requested ${requestedRole} for ${application.university} (${application.universityId})${application.department ? ' / ' + application.department + ' (' + application.departmentId + ')' : ''}.`,
    ip: getClientIp(req),
  });

  return res.status(202).json({
    success: true,
    status: 'PENDING',
    application: publicApplication(application),
    message: 'Request submitted for administrator review. Your account remains unchanged while pending.',
  });
});

app.get('/api/admin/applications', requireAdminAuth, (_req: AdminRequest, res) => {
  return res.json({ success: true, applications: adminStore.adminApplications!.map(publicApplication) });
});

app.post('/api/admin/applications/:id/review', requireAnyAdminAuth, (req: AdminRequest, res) => {
  const { decision, reviewerNote } = req.body || {};
  if (!['APPROVED', 'REJECTED'].includes(decision)) return res.status(400).json({ error: 'Decision must be APPROVED or REJECTED.' });
  const application = adminStore.adminApplications!.find((item) => item.id === req.params.id);
  if (!application) return res.status(404).json({ error: 'Admin application not found.' });
  if (application.status !== 'PENDING') return res.status(409).json({ error: 'This application has already been reviewed.' });

  const reviewer = req.adminUser!;

  // Reviewers cannot approve or reject their own requests
  if (
    (application.firebaseUid && application.firebaseUid === reviewer.firebaseUid) ||
    application.email.toLowerCase() === reviewer.email.toLowerCase()
  ) {
    return res.status(403).json({ error: 'You cannot review your own administrator request.' });
  }

  // Authorization checks per role
  if (application.type === 'CO_ADMIN') {
    if (reviewer.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ error: 'Only a Super Admin may review Co-admin applications.' });
    }
  } else if (application.type === 'UNIVERSITY_ADMIN') {
    if (reviewer.role !== 'SUPER_ADMIN' && reviewer.role !== 'CO_ADMIN') {
      return res.status(403).json({ error: 'Only central administrators (Super Admin or Co-admin) may approve University Admin requests.' });
    }
  } else if (application.type === 'DEPARTMENT_ADMIN') {
    if (reviewer.role === 'DEPARTMENT_ADMIN') {
      return res.status(403).json({ error: 'Department Admins cannot approve administrator requests.' });
    }
    if (reviewer.role === 'UNIVERSITY_ADMIN') {
      if (!sameInstitution(institutionUniversity(reviewer), application.university)) {
        return res.status(403).json({ error: 'University Admins may only review requests for their assigned university.' });
      }
    }
  }

  if (decision === 'APPROVED') {
    const role = application.type;
    let validUni: AuthoritativeUniversity | undefined;
    let validDept: AuthoritativeDepartment | undefined;

    // Co-admins are not tied to an institution; the other roles must point at one that still exists.
    if (role !== 'CO_ADMIN') {
      const catalog = getAuthoritativeCatalog();
      validUni = application.universityId
        ? catalog.universities.find((u) => u.id === application.universityId)
        : catalog.universities.find((u) => sameInstitution(u.name, application.university));
      if (!validUni) return res.status(404).json({ error: 'The requested university no longer exists.' });
      if (role === 'DEPARTMENT_ADMIN') {
        validDept = application.departmentId
          ? catalog.departments.find((d) => d.id === application.departmentId && d.universityId === validUni!.id)
          : catalog.departments.find((d) =>
              sameInstitution(d.name, application.department) &&
              (d.universityId === validUni!.id || sameInstitution(d.universityName, validUni!.name))
            );
        if (!validDept) {
          return res.status(404).json({ error: 'The requested department no longer exists or does not belong to this university.' });
        }
      }
    }
    // Old applications without a proven identity cannot be approved.
    if (!application.firebaseUid) {
      return res.status(409).json({ error: 'This application has no confirmed account. Ask the person to sign in and apply again.' });
    }

    const existingUser = adminStore.users.find(
      (user) => user.firebaseUid === application.firebaseUid || user.email === application.email
    );
    // Approving a smaller role must never take power away from a central administrator.
    if (existingUser && ['SUPER_ADMIN', 'ADMIN', 'CO_ADMIN'].includes(existingUser.role)) {
      return res.status(409).json({ error: 'This person already has a central administrator account.' });
    }
    const now = new Date().toISOString();
    const assignment = {
      role,
      status: 'APPROVED' as const,
      // Approved people sign in through Firebase as the exact account that applied.
      passwordHash: '',
      firebaseUid: application.firebaseUid,
      university: validUni?.name || '',
      assignedUniversity: validUni?.name || '',
      universityId: validUni?.id || '',
      department: validDept?.name || '',
      assignedDepartment: validDept?.name || '',
      departmentId: validDept?.id || '',
      profileType: role === 'CO_ADMIN' ? 'Co-admin' : role === 'UNIVERSITY_ADMIN' ? 'University admin' : 'Department admin',
      updatedAt: now,
    };
    if (existingUser) {
      endSessionsOf(existingUser.id);
      Object.assign(existingUser, assignment);
    } else {
      adminStore.users.push({
        id: 'usr-' + crypto.randomBytes(12).toString('hex'),
        email: application.email,
        name: application.name,
        createdAt: now,
        ...assignment,
      });
    }
  }

  application.status = decision;
  application.reviewedAt = new Date().toISOString();
  application.reviewedBy = reviewer.id;
  application.reviewerNote = typeof reviewerNote === 'string' ? reviewerNote.trim().slice(0, 500) : '';
  persistAdminStore();

  recordAuditLog({
    actorId: reviewer.id,
    actorEmail: reviewer.email,
    actorRole: reviewer.role,
    action: 'ADMIN_APPLICATION_' + decision,
    targetType: 'ADMIN_APPLICATION',
    targetId: application.id,
    details: `Reviewed ${application.type} request for ${application.email} (${application.university || 'Platform'}${application.department ? ' / ' + application.department : ''}): ${decision}.${application.reviewerNote ? ' Reason: ' + application.reviewerNote : ''}`,
    ip: getClientIp(req),
  });

  return res.json({
    success: true,
    application: publicApplication(application),
    message: 'Application ' + decision.toLowerCase() + '.',
  });
});

function startAdminSession(user: AdminUser, ip: string): string {
  const token = generateSessionToken();
  const now = Date.now();
  activeAdminSessions.set(token, {
    token,
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
    lastActivityAt: now,
    ip,
  });
  user.lastLoginAt = new Date(now).toISOString();
  return token;
}

function adminSummary(user: AdminUser) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    status: user.status,
    university: user.university,
    department: user.department,
    assignedUniversity: user.assignedUniversity,
    assignedDepartment: user.assignedDepartment,
    lastLoginAt: user.lastLoginAt,
    hasPassword: Boolean(user.passwordHash),
  };
}

// Compared against when no account matches, so a wrong email takes as long as a wrong password.
const DUMMY_PASSWORD_HASH = hashPassword(crypto.randomBytes(16).toString('hex'));

// Password login for central administrators who have set a server password.
app.post('/api/admin/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  const clientIp = getClientIp(req);
  if (!isText(email, 254) || !isText(password, 200) || !email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const normalizedEmail = email.trim().toLowerCase();

  // Checked before the password: a locked account must not reveal whether a guess was right.
  if (isRateLimited(clientIp, normalizedEmail)) {
    return res.status(429).json({ error: 'Too many failed attempts. Wait 15 minutes, or sign in with Google.' });
  }

  const user = adminStore.users.find((u) => u.email === normalizedEmail);
  const passwordMatches = verifyPassword(password, user?.passwordHash || DUMMY_PASSWORD_HASH);
  const allowed =
    user && user.passwordHash && passwordMatches && user.status === 'APPROVED' &&
    ['ADMIN', 'SUPER_ADMIN', 'CO_ADMIN'].includes(user.role);

  if (!allowed) {
    recordFailedLogin(clientIp, normalizedEmail);
    recordAuditLog({
      actorId: user?.id || 'anonymous',
      actorEmail: normalizedEmail,
      actorRole: user?.role || 'UNKNOWN',
      action: 'ADMIN_LOGIN_FAILED',
      targetType: 'AUTH',
      targetId: user?.id || normalizedEmail,
      details: 'Failed administrator password login.',
      ip: clientIp,
    });
    return res.status(401).json({ error: 'Invalid administrative credentials.' });
  }

  resetFailedLogin(clientIp, normalizedEmail);
  const token = startAdminSession(user, clientIp);
  recordAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'ADMIN_LOGIN_SUCCESS',
    targetType: 'SESSION',
    targetId: user.id,
    details: `Administrator logged into ${user.role} workspace.`,
    ip: clientIp,
  });
  return res.json({ success: true, token, user: adminSummary(user) });
});

// Sign in with the Firebase account (Google or email) that was given the administrator role.
app.post('/api/admin/auth/firebase-login', rateLimit('admin-firebase', 30, 15 * 60 * 1000), async (req, res) => {
  const clientIp = getClientIp(req);
  let identity: FirebaseIdentity | null;
  try {
    identity = await verifyFirebaseToken(req.body?.idToken);
  } catch (error) {
    console.error('Firebase ID token verification failed:', error);
    return res.status(503).json({ error: 'Unable to verify Firebase authentication at this time.' });
  }
  if (!identity) return res.status(401).json({ error: 'Firebase authentication token is invalid or expired.' });
  if (!identity.email || !identity.emailVerified) {
    return res.status(403).json({ error: 'Verify the Firebase account email before using administrator sign-in.' });
  }

  let user = adminStore.users.find((u) => u.email === identity!.email);
  if (!user && SUPER_ADMIN_EMAILS.includes(identity.email)) {
    user = newSuperAdmin(identity.email);
    adminStore.users.push(user);
  }
  if (!user || !ADMIN_ROLES.includes(user.role) || user.status !== 'APPROVED') {
    return res.status(403).json({ error: 'Access denied: User has no active administrator assignment.' });
  }
  if (user.firebaseUid && user.firebaseUid !== identity.uid) {
    return res.status(403).json({ error: 'Access denied: Firebase identity does not match the approved administrator assignment.' });
  }
  user.firebaseUid = identity.uid;

  const token = startAdminSession(user, clientIp);
  recordAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'ADMIN_FIREBASE_LOGIN_SUCCESS',
    targetType: 'SESSION',
    targetId: user.id,
    details: `Administrator logged into ${user.role} workspace via Firebase Auth verification.`,
    ip: clientIp,
  });
  return res.json({ success: true, token, user: adminSummary(user) });
});

// Admin Logout (Session Invalidation)
app.post('/api/admin/auth/logout', requireAnyAdminAuth, (req: AdminRequest, res) => {
  const token = req.adminSession?.token;
  if (token) {
    activeAdminSessions.delete(token);
  }

  if (req.adminUser) {
    recordAuditLog({
      actorId: req.adminUser.id,
      actorEmail: req.adminUser.email,
      actorRole: req.adminUser.role,
      action: 'ADMIN_LOGOUT',
      targetType: 'SESSION',
      targetId: req.adminUser.id,
      details: 'Administrator logged out. Session invalidated server-side.',
    });
  }

  return res.json({ success: true, message: 'Admin session terminated successfully.' });
});

// Admin Auth Status / Current User
app.get('/api/admin/auth/me', requireAnyAdminAuth, (req: AdminRequest, res) => {
  return res.json({ authenticated: true, user: adminSummary(req.adminUser!) });
});

// Admin Password Change
app.post('/api/admin/auth/change-password', requireAdminAuth, (req: AdminRequest, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!isText(newPassword, 200) || newPassword.length < 12) {
    return res.status(400).json({ error: 'The new password must be at least 12 characters long.' });
  }

  const user = req.adminUser!;
  // An administrator who signed in with Google and never had a password may set the first one.
  if (user.passwordHash) {
    const ip = getClientIp(req);
    if (isRateLimited(ip, user.email)) return res.status(429).json({ error: 'Too many failed attempts. Wait 15 minutes.' });
    if (!isText(currentPassword, 200) || !verifyPassword(currentPassword, user.passwordHash)) {
      recordFailedLogin(ip, user.email);
      return res.status(400).json({ error: 'Current password verification failed.' });
    }
  }

  user.passwordHash = hashPassword(newPassword);
  user.updatedAt = new Date().toISOString();
  // Anyone who was signed in with the old password is signed out.
  endSessionsOf(user.id, req.adminSession!.token);

  recordAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'ADMIN_PASSWORD_CHANGED',
    targetType: 'USER',
    targetId: user.id,
    details: 'Administrator successfully rotated authentication password.',
  });

  return res.json({ success: true, message: 'Password updated successfully.' });
});

// ------------------------------------------
// UNIVERSITY & DEPARTMENT MANAGEMENT APIS
// ------------------------------------------

// GET /api/news/live - Recent headlines from news sites. Only known universities are searched.
app.get('/api/news/live', rateLimit('news', 60, 60 * 1000), async (req, res) => {
  const requested = typeof req.query.university === 'string' ? req.query.university.trim() : '';
  const university = requested
    ? getAuthoritativeCatalog().universities.find((u) => u.name.toLowerCase() === requested.toLowerCase())?.name
    : '';
  if (university === undefined) return res.status(404).json({ error: 'Unknown university.' });
  const { items, live } = await getHeadlines(university);
  return res.json({ success: true, live, items });
});

// GET /api/universities/custom (Public & Admin)
app.get('/api/universities/custom', (_req, res) => {
  return res.json({
    success: true,
    logos: customUniStore.logos || {},
    departments: customUniStore.departments || {},
    customUniversities: customUniStore.customUniversities || [],
    customDepartments: customUniStore.customDepartments || [],
  });
});

// Everything written here is shown to every visitor, so links and names are checked first.
function checkDirectoryInput(req: express.Request, res: express.Response, next: express.NextFunction) {
  const { name, university, universityName, id, logoUrl, website } = req.body || {};
  const names = [name, university, universityName, id].filter((value) => value !== undefined && value !== null);
  if (names.some((value) => !isText(value, 240) || UNSAFE_KEYS.has(value.trim()))) {
    return res.status(400).json({ error: 'That name cannot be used.' });
  }
  if (logoUrl && (!isText(logoUrl, 900_000) || !isSafeImageUrl(logoUrl.trim()))) {
    return res.status(400).json({ error: 'The logo must be an HTTPS address or an image file.' });
  }
  if (website && (!isText(website, 1000) || !/^https?:\/\//i.test(website.trim()))) {
    return res.status(400).json({ error: 'The website must start with https://' });
  }
  return next();
}
for (const prefix of ['/api/admin/universities', '/api/universities', '/api/admin/departments', '/api/institution']) {
  app.use(prefix, checkDirectoryInput);
}
app.param('id', (_req, res, next, id: string) =>
  id.length > 400 || UNSAFE_KEYS.has(id.trim()) ? res.status(400).json({ error: 'Invalid identifier.' }) : next()
);

// PUT /api/admin/universities/:id/logo and alias /api/universities/:id/logo
const handleUniversityLogoUpdate = (req: express.Request, res: express.Response) => {
  const { id } = req.params;
  const { logoUrl, universityName } = req.body || {};

  if (!isText(logoUrl, 900_000) || !isSafeImageUrl(logoUrl.trim())) {
    return res.status(400).json({ error: 'The logo must be an HTTPS address or an image file.' });
  }
  if (UNSAFE_KEYS.has(id) || (universityName !== undefined && (!isText(universityName, 200) || UNSAFE_KEYS.has(universityName.trim())))) {
    return res.status(400).json({ error: 'That university name cannot be used.' });
  }

  const key = id.trim();
  const trimmedLogo = logoUrl.trim();
  customUniStore.logos[key] = trimmedLogo;
  customUniStore.logos[key.toLowerCase()] = trimmedLogo;
  if (universityName && typeof universityName === 'string') {
    const uniTrim = universityName.trim();
    customUniStore.logos[uniTrim] = trimmedLogo;
    customUniStore.logos[uniTrim.toLowerCase()] = trimmedLogo;
  }

  let existing = customUniStore.customUniversities.find(
    (u) => u.id === key || (universityName && u.name.toLowerCase() === universityName.toLowerCase())
  );
  if (existing) {
    existing.logoUrl = trimmedLogo;
  } else {
    customUniStore.customUniversities.push({
      id: key,
      name: universityName || key,
      location: '',
      logoUrl: trimmedLogo,
      departments: [],
      createdAt: new Date().toISOString(),
    });
  }

  persistCustomUniStore();

  const actor = (req as AdminRequest).adminUser;
  if (actor) {
    recordAuditLog({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UNIVERSITY_LOGO_MANUALLY_UPDATED',
      targetType: 'UNIVERSITY',
      targetId: key,
      details: `Updated logo for university ${universityName || key} to: ${trimmedLogo.substring(0, 80)}...`,
    });
  }

  return res.json({
    success: true,
    universityId: key,
    logoUrl: trimmedLogo,
    message: 'University logo updated successfully.',
  });
};

app.put('/api/admin/universities/:id/logo', requireAdminAuth, handleUniversityLogoUpdate);
app.put('/api/universities/:id/logo', requireAdminAuth, handleUniversityLogoUpdate);

// PUT /api/admin/universities/:id and alias /api/universities/:id (Edit university details)
const handleUniversityDetailsUpdate = (req: express.Request, res: express.Response) => {
  const { id } = req.params;
  const {
    name,
    shortName,
    type,
    location,
    logoUrl,
    website,
    departments,
    description,
    overview,
    status,
  } = req.body || {};

  const key = id.trim();
  const trimmedName = name ? String(name).trim() : '';
  let existing = customUniStore.customUniversities.find(
    (u) => u.id === key || (trimmedName && u.name.toLowerCase() === trimmedName.toLowerCase())
  );

  const finalOverview = overview !== undefined ? String(overview).trim() : (description !== undefined ? String(description).trim() : '');

  if (existing) {
    if (trimmedName) existing.name = trimmedName;
    if (shortName !== undefined) existing.shortName = String(shortName).trim();
    if (type) existing.type = type;
    if (location !== undefined) existing.location = String(location).trim();
    if (logoUrl !== undefined && String(logoUrl).trim()) existing.logoUrl = String(logoUrl).trim();
    if (website !== undefined) existing.website = String(website).trim();
    if (finalOverview) existing.description = finalOverview;
    if (status !== undefined) (existing as any).status = status;
    if (Array.isArray(departments)) {
      existing.departments = departments.map((d: any) => String(d).trim()).filter(Boolean);
    }
  } else {
    existing = {
      id: key,
      name: trimmedName || key,
      shortName: shortName ? String(shortName).trim() : '',
      type: type || 'Public',
      location: location ? String(location).trim() : '',
      logoUrl: logoUrl ? String(logoUrl).trim() : '',
      website: website ? String(website).trim() : '',
      departments: Array.isArray(departments) ? departments.map((d: any) => String(d).trim()).filter(Boolean) : [],
      description: finalOverview,
      createdAt: new Date().toISOString(),
    };
    if (status !== undefined) (existing as any).status = status;
    customUniStore.customUniversities.push(existing);
  }

  if (existing.logoUrl) {
    customUniStore.logos[key] = existing.logoUrl;
    customUniStore.logos[key.toLowerCase()] = existing.logoUrl;
    if (existing.name) {
      customUniStore.logos[existing.name] = existing.logoUrl;
      customUniStore.logos[existing.name.toLowerCase()] = existing.logoUrl;
    }
  }

  if (Array.isArray(departments)) {
    const cleaned = departments.map((d: any) => String(d).trim()).filter(Boolean);
    customUniStore.departments[key] = cleaned;
    if (existing.name) customUniStore.departments[existing.name] = cleaned;
  }

  persistCustomUniStore();

  const actor = (req as AdminRequest).adminUser;
  if (actor) {
    recordAuditLog({
      actorId: actor.id,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: 'UNIVERSITY_MANUALLY_UPDATED',
      targetType: 'UNIVERSITY',
      targetId: key,
      details: `Updated details for university: ${existing.name} (${key}).`,
    });
  }

  return res.json({
    success: true,
    university: existing,
    message: 'University details updated successfully.',
  });
};

app.put('/api/admin/universities/:id', requireAdminAuth, handleUniversityDetailsUpdate);
app.put('/api/universities/:id', requireAdminAuth, handleUniversityDetailsUpdate);
app.post('/api/admin/universities', requireAdminAuth, (req: AdminRequest, res) => {
  const uniId = req.body?.id || ('uni-' + encodeURIComponent(String(req.body?.name || '').toLowerCase().replace(/[^a-z0-9]/g, '-')));
  req.params = { id: uniId };
  return handleUniversityDetailsUpdate(req, res);
});
app.post('/api/universities', requireAdminAuth, (req: AdminRequest, res) => {
  const uniId = req.body?.id || ('uni-' + encodeURIComponent(String(req.body?.name || '').toLowerCase().replace(/[^a-z0-9]/g, '-')));
  req.params = { id: uniId };
  return handleUniversityDetailsUpdate(req, res);
});

// DELETE /api/admin/universities/:id (Delete university)
app.delete('/api/admin/universities/:id', requireAdminAuth, (req: AdminRequest, res) => {
  const { id } = req.params;
  const key = id.trim();

  const found = customUniStore.customUniversities.find((u) => u.id === key);
  const uniName = found?.name || key;

  customUniStore.customUniversities = customUniStore.customUniversities.filter((u) => u.id !== key);
  delete customUniStore.logos[key];
  delete customUniStore.logos[uniName];
  delete customUniStore.departments[key];
  delete customUniStore.departments[uniName];

  persistCustomUniStore();

  recordAuditLog({
    actorId: req.adminUser!.id,
    actorEmail: req.adminUser!.email,
    actorRole: req.adminUser!.role,
    action: 'UNIVERSITY_DELETED',
    targetType: 'UNIVERSITY',
    targetId: key,
    details: `Deleted university: ${uniName} (${key}).`,
  });

  return res.json({
    success: true,
    universityId: key,
    message: `University ${uniName} removed successfully.`,
  });
});

// PUT /api/admin/departments/:id (Update department info & emblem manually)
app.put('/api/admin/departments/:id', requireAdminAuth, (req: AdminRequest, res) => {
  const { id } = req.params;
  const { name, university, group, faculty, status, logoUrl, description } = req.body || {};
  const key = id.trim();

  if (!customUniStore.customDepartments) customUniStore.customDepartments = [];
  let existing = customUniStore.customDepartments.find((d) => d.id === key);
  if (existing) {
    if (name) existing.name = String(name).trim();
    if (university) existing.university = String(university).trim();
    if (group) existing.group = String(group).trim();
    if (faculty !== undefined) existing.faculty = String(faculty).trim();
    if (status !== undefined) existing.status = String(status).trim();
    if (logoUrl !== undefined) existing.logoUrl = String(logoUrl).trim();
    if (description !== undefined) existing.description = String(description).trim();
    existing.updatedAt = new Date().toISOString();
  } else {
    existing = {
      id: key,
      name: String(name || '').trim(),
      university: String(university || '').trim(),
      group: String(group || 'Engineering').trim(),
      faculty: faculty ? String(faculty).trim() : '',
      status: status || 'Active',
      logoUrl: logoUrl ? String(logoUrl).trim() : '',
      description: description ? String(description).trim() : '',
      updatedAt: new Date().toISOString(),
    };
    customUniStore.customDepartments.push(existing);
  }

  persistCustomUniStore();

  recordAuditLog({
    actorId: req.adminUser!.id,
    actorEmail: req.adminUser!.email,
    actorRole: req.adminUser!.role,
    action: 'DEPARTMENT_MANUALLY_UPDATED',
    targetType: 'DEPARTMENT',
    targetId: key,
    details: `Updated details for department: ${existing.name} (${existing.university}).`,
  });

  return res.json({
    success: true,
    department: existing,
    message: 'Department details updated successfully.',
  });
});

// ------------------------------------------
// INSTITUTION-SCOPED ADMIN WORKSPACE APIs
// ------------------------------------------
function requireInstitutionAdmin(req: AdminRequest, res: express.Response, next: express.NextFunction) {
  requireAnyAdminAuth(req, res, () => {
    const admin = req.adminUser;
    if (!admin || !isInstitutionAdminRole(admin.role)) {
      return res.status(403).json({ error: 'Institution administrator authorization required.' });
    }
    if (!institutionUniversity(admin) ||
        (admin.role === 'DEPARTMENT_ADMIN' && !institutionDepartment(admin))) {
      return res.status(403).json({ error: 'This administrator has no complete institution assignment.' });
    }
    next();
  });
}

function canManageScopedDepartment(admin: AdminUser, department: CustomDepartmentItem): boolean {
  if (!sameInstitution(department.university, institutionUniversity(admin))) return false;
  if (admin.role === 'UNIVERSITY_ADMIN') return true;
  return admin.role === 'DEPARTMENT_ADMIN' && sameInstitution(department.name, institutionDepartment(admin));
}

function scopedDepartmentNames(admin: AdminUser): string[] {
  const university = institutionUniversity(admin);
  const fromRecords = (customUniStore.customDepartments || [])
    .filter((item) => sameInstitution(item.university, university))
    .map((item) => item.name);
  const fromCatalog = (customUniStore.departments || {})[university] ||
    (customUniStore.departments || {})[university.toLowerCase()] || [];
  const names = Array.from(new Set([...fromRecords, ...fromCatalog].map((name) => String(name).trim()).filter(Boolean)));
  if (admin.role === 'DEPARTMENT_ADMIN') {
    const assigned = institutionDepartment(admin);
    return assigned ? [names.find((name) => sameInstitution(name, assigned)) || assigned] : [];
  }
  return names;
}

function scopedAdminUser(admin: AdminUser) {
  const { passwordHash, firebaseUid, ...safe } = admin;
  return safe;
}

app.get('/api/institution/dashboard', requireInstitutionAdmin, (req: AdminRequest, res) => {
  const actor = req.adminUser!;
  const university = institutionUniversity(actor);
  const departments = (customUniStore.customDepartments || []).filter((item) =>
    sameInstitution(item.university, university) &&
    (actor.role === 'UNIVERSITY_ADMIN' || sameInstitution(item.name, institutionDepartment(actor)))
  );
  const scopedUsers = adminStore.users.filter((user) =>
    isInstitutionAdminRole(user.role) &&
    sameInstitution(user.assignedUniversity || user.university, university) &&
    (actor.role === 'UNIVERSITY_ADMIN' ||
      (user.role === 'DEPARTMENT_ADMIN' && sameInstitution(user.assignedDepartment || user.department, institutionDepartment(actor))))
  );
  const applications = (adminStore.adminApplications || []).filter((item) =>
    item.type !== 'CO_ADMIN' &&
    sameInstitution(item.university, university) &&
    (actor.role === 'UNIVERSITY_ADMIN' ||
      (item.type === 'DEPARTMENT_ADMIN' && sameInstitution(item.department, institutionDepartment(actor))))
  );
  return res.json({
    success: true,
    scope: { role: actor.role, university, department: actor.role === 'DEPARTMENT_ADMIN' ? institutionDepartment(actor) : null },
    stats: {
      departments: actor.role === 'DEPARTMENT_ADMIN' ? 1 : scopedDepartmentNames(actor).length,
      activeAdmins: scopedUsers.filter((user) => user.status === 'APPROVED').length,
      pendingApplications: applications.filter((item) => item.status === 'PENDING').length,
    },
    departments: departments.filter((item) => canManageScopedDepartment(actor, item)),
  });
});

app.get('/api/institution/catalog', requireInstitutionAdmin, (req: AdminRequest, res) => {
  const actor = req.adminUser!;
  const universityName = institutionUniversity(actor);
  const university = (customUniStore.customUniversities || []).find((item) =>
    sameInstitution(item.name, universityName) || sameInstitution(item.id, universityName)
  ) || null;
  const allDepartments = (customUniStore.customDepartments || []).filter((item) =>
    sameInstitution(item.university, universityName)
  );
  const visibleDepartments = actor.role === 'DEPARTMENT_ADMIN'
    ? allDepartments.filter((item) => sameInstitution(item.name, institutionDepartment(actor)))
    : allDepartments;
  return res.json({
    success: true,
    scope: { role: actor.role, university: universityName, department: actor.role === 'DEPARTMENT_ADMIN' ? institutionDepartment(actor) : null },
    university,
    departments: visibleDepartments,
    departmentNames: scopedDepartmentNames(actor),
  });
});

app.put('/api/institution/university', requireInstitutionAdmin, (req: AdminRequest, res) => {
  const actor = req.adminUser!;
  if (actor.role !== 'UNIVERSITY_ADMIN') {
    return res.status(403).json({ error: 'Only a University Admin can edit university details.' });
  }
  const scopeName = institutionUniversity(actor);
  const body = req.body || {};
  if (body.name !== undefined && !sameInstitution(body.name, scopeName)) {
    return res.status(403).json({ error: 'University name and scope cannot be changed from this workspace.' });
  }
  // The scope comes from the assignment. An id in the request could name someone else's university.
  const key = 'uni-' + scopeName.toLowerCase().replace(/[^a-z0-9]/g, '-');
  let university = (customUniStore.customUniversities || []).find((item) =>
    sameInstitution(item.name, scopeName) || sameInstitution(item.id, key)
  );
  if (!university) {
    university = {
      id: key,
      name: scopeName,
      type: 'Public',
      location: '',
      departments: scopedDepartmentNames(actor),
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(customUniStore.customUniversities)) customUniStore.customUniversities = [];
    customUniStore.customUniversities.push(university);
  }
  if (body.shortName !== undefined) university.shortName = String(body.shortName).trim().slice(0, 80);
  if (body.location !== undefined) university.location = String(body.location).trim().slice(0, 240);
  if (body.logoUrl !== undefined) university.logoUrl = String(body.logoUrl).trim();
  if (body.website !== undefined) university.website = String(body.website).trim().slice(0, 1000);
  if (body.description !== undefined) university.description = String(body.description).trim().slice(0, 4000);
  if (university.logoUrl) {
    customUniStore.logos[university.id] = university.logoUrl;
    customUniStore.logos[university.name] = university.logoUrl;
  }
  persistCustomUniStore();
  recordAuditLog({
    actorId: actor.id, actorEmail: actor.email, actorRole: actor.role,
    action: 'INSTITUTION_UNIVERSITY_PROFILE_UPDATED', targetType: 'UNIVERSITY',
    targetId: university.id, details: 'Updated scoped university profile: ' + university.name,
  });
  return res.json({ success: true, university });
});

app.post('/api/institution/departments', requireInstitutionAdmin, (req: AdminRequest, res) => {
  const actor = req.adminUser!;
  if (actor.role !== 'UNIVERSITY_ADMIN') {
    return res.status(403).json({ error: 'Only a University Admin can create departments.' });
  }
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 160) return res.status(400).json({ error: 'A department name of 1–160 characters is required.' });
  const university = institutionUniversity(actor);
  if ((customUniStore.customDepartments || []).some((item) =>
    sameInstitution(item.university, university) && sameInstitution(item.name, name)
  )) return res.status(409).json({ error: 'This department already exists in your university.' });
  const id = 'dept-' + encodeURIComponent((university + '-' + name).toLowerCase().replace(/[^a-z0-9]/g, '-'));
  if (!Array.isArray(customUniStore.customDepartments)) customUniStore.customDepartments = [];
  const department: CustomDepartmentItem = {
    id, name, university,
    group: typeof req.body?.group === 'string' ? req.body.group.trim().slice(0, 120) : 'General',
    faculty: typeof req.body?.faculty === 'string' ? req.body.faculty.trim().slice(0, 160) : '',
    status: 'Active',
    description: typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 4000) : '',
    logoUrl: '',
    updatedAt: new Date().toISOString(),
  };
  customUniStore.customDepartments.push(department);
  const uniRecord = (customUniStore.customUniversities || []).find((item) => sameInstitution(item.name, university));
  if (uniRecord && !uniRecord.departments.some((item) => sameInstitution(item, name))) uniRecord.departments.push(name);
  if (!Array.isArray(customUniStore.departments[university])) customUniStore.departments[university] = [];
  if (!customUniStore.departments[university].some((item) => sameInstitution(item, name))) customUniStore.departments[university].push(name);
  persistCustomUniStore();
  recordAuditLog({
    actorId: actor.id, actorEmail: actor.email, actorRole: actor.role,
    action: 'INSTITUTION_DEPARTMENT_CREATED', targetType: 'DEPARTMENT', targetId: id,
    details: 'Created department ' + name + ' under ' + university,
  });
  return res.status(201).json({ success: true, department });
});

app.put('/api/institution/departments/:id', requireInstitutionAdmin, (req: AdminRequest, res) => {
  const actor = req.adminUser!;
  const id = String(req.params.id || '').trim();
  let department = (customUniStore.customDepartments || []).find((item) => item.id === id);
  if (!department) {
    const catalogName = scopedDepartmentNames(actor).find((name) =>
      ('dept-' + encodeURIComponent((institutionUniversity(actor) + '-' + name).toLowerCase().replace(/[^a-z0-9]/g, '-'))) === id
    );
    if (catalogName && (actor.role === 'UNIVERSITY_ADMIN' ||
        (actor.role === 'DEPARTMENT_ADMIN' && sameInstitution(catalogName, institutionDepartment(actor))))) {
      department = {
        id, name: catalogName, university: institutionUniversity(actor), group: 'General',
        status: 'Active', updatedAt: new Date().toISOString(),
      };
      if (!Array.isArray(customUniStore.customDepartments)) customUniStore.customDepartments = [];
      customUniStore.customDepartments.push(department);
    }
  }
  if (!department) return res.status(404).json({ error: 'Department not found in the institution catalogue.' });
  if (!canManageScopedDepartment(actor, department)) {
    return res.status(403).json({ error: 'This department is outside your assigned scope.' });
  }
  const body = req.body || {};
  if (body.university !== undefined && !sameInstitution(body.university, institutionUniversity(actor))) {
    return res.status(403).json({ error: 'Department university cannot be changed from this workspace.' });
  }
  if (body.name !== undefined && !sameInstitution(body.name, department.name)) {
    return res.status(403).json({ error: 'Department identity cannot be renamed from this workspace.' });
  }
  if (body.group !== undefined) department.group = String(body.group).trim().slice(0, 120);
  if (body.faculty !== undefined) department.faculty = String(body.faculty).trim().slice(0, 160);
  if (body.status !== undefined) department.status = String(body.status).trim().slice(0, 40);
  if (body.logoUrl !== undefined) department.logoUrl = String(body.logoUrl).trim();
  if (body.description !== undefined) department.description = String(body.description).trim().slice(0, 4000);
  department.updatedAt = new Date().toISOString();
  persistCustomUniStore();
  recordAuditLog({
    actorId: actor.id, actorEmail: actor.email, actorRole: actor.role,
    action: 'INSTITUTION_DEPARTMENT_UPDATED', targetType: 'DEPARTMENT', targetId: id,
    details: 'Updated scoped department ' + department.name + ' under ' + department.university,
  });
  return res.json({ success: true, department });
});

app.delete('/api/institution/departments/:id', requireInstitutionAdmin, (req: AdminRequest, res) => {
  const actor = req.adminUser!;
  if (actor.role !== 'UNIVERSITY_ADMIN') {
    return res.status(403).json({ error: 'Only a University Admin can remove departments.' });
  }
  const id = String(req.params.id || '').trim();
  let department = (customUniStore.customDepartments || []).find((item) => item.id === id);
  if (!department) {
    const catalogName = scopedDepartmentNames(actor).find((name) =>
      ('dept-' + encodeURIComponent((institutionUniversity(actor) + '-' + name).toLowerCase().replace(/[^a-z0-9]/g, '-'))) === id
    );
    if (catalogName) department = { id, name: catalogName, university: institutionUniversity(actor), group: 'General' };
  }
  if (!department) return res.status(404).json({ error: 'Department not found in the institution catalogue.' });
  if (!sameInstitution(department.university, institutionUniversity(actor))) {
    return res.status(403).json({ error: 'This department is outside your university scope.' });
  }
  customUniStore.customDepartments = (customUniStore.customDepartments || []).filter((item) => item.id !== id);
  customUniStore.departments[institutionUniversity(actor)] =
    (customUniStore.departments[institutionUniversity(actor)] || []).filter((name) => !sameInstitution(name, department.name));
  const uniRecord = (customUniStore.customUniversities || []).find((item) => sameInstitution(item.name, institutionUniversity(actor)));
  if (uniRecord) uniRecord.departments = uniRecord.departments.filter((name) => !sameInstitution(name, department.name));
  persistCustomUniStore();
  recordAuditLog({
    actorId: actor.id, actorEmail: actor.email, actorRole: actor.role,
    action: 'INSTITUTION_DEPARTMENT_DELETED', targetType: 'DEPARTMENT', targetId: id,
    details: 'Removed department ' + department.name + ' from ' + department.university,
  });
  return res.json({ success: true, departmentId: id });
});

app.get('/api/institution/admins', requireInstitutionAdmin, (req: AdminRequest, res) => {
  const actor = req.adminUser!;
  const university = institutionUniversity(actor);
  const users = adminStore.users.filter((user) =>
    isInstitutionAdminRole(user.role) &&
    sameInstitution(user.assignedUniversity || user.university, university) &&
    (actor.role === 'UNIVERSITY_ADMIN' ||
      (user.role === 'DEPARTMENT_ADMIN' && sameInstitution(user.assignedDepartment || user.department, institutionDepartment(actor))))
  ).map(scopedAdminUser);
  const applications = (adminStore.adminApplications || []).filter((item) =>
    item.type !== 'CO_ADMIN' &&
    sameInstitution(item.university, university) &&
    (actor.role === 'UNIVERSITY_ADMIN' ||
      (item.type === 'DEPARTMENT_ADMIN' && sameInstitution(item.department, institutionDepartment(actor))))
  ).map(publicApplication);
  return res.json({ success: true, admins: users, applications });
});

// ------------------------------------------
// PROTECTED ADMIN USER MANAGEMENT APIS
// ------------------------------------------

// Members live in Firebase. These routes manage administrator accounts only.
function publicAdmin({ passwordHash, firebaseUid, ...safe }: AdminUser) {
  return safe;
}

const activeSuperAdmins = () =>
  adminStore.users.filter((user) => user.role === 'SUPER_ADMIN' && user.status === 'APPROVED').length;

app.get('/api/admin/users', requireAdminAuth, (_req, res) => {
  const users = adminStore.users.filter((user) => ADMIN_ROLES.includes(user.role)).map(publicAdmin);
  return res.json({ success: true, count: users.length, users });
});

// Add an administrator. They sign in with this Google or email account; no password is made up for them.
app.post('/api/admin/users', requireSuperAdmin, (req: AdminRequest, res) => {
  const { name, email, role } = req.body || {};
  if (!isText(name, 120) || name.trim().length < 2) return res.status(400).json({ error: 'Enter a name.' });
  if (!isText(email, 254) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
    return res.status(400).json({ error: 'Only central administrators can be added here.' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (adminStore.users.some((user) => user.email === normalizedEmail)) {
    return res.status(409).json({ error: 'An administrator with this email already exists.' });
  }
  const now = new Date().toISOString();
  const newUser: AdminUser = {
    id: 'usr-' + crypto.randomBytes(12).toString('hex'),
    email: normalizedEmail,
    passwordHash: '',
    name: name.trim(),
    role,
    status: 'APPROVED',
    profileType: 'Admin',
    createdAt: now,
    updatedAt: now,
  };
  adminStore.users.push(newUser);
  recordAuditLog({
    actorId: req.adminUser!.id,
    actorEmail: req.adminUser!.email,
    actorRole: req.adminUser!.role,
    action: 'ADMIN_CREATED',
    targetType: 'USER',
    targetId: newUser.id,
    details: `Added ${newUser.name} (${newUser.email}) as ${newUser.role}.`,
    ip: getClientIp(req),
  });
  return res.status(201).json({ success: true, user: publicAdmin(newUser) });
});

// POST /api/admin/users/:id/role - Role change (Super Admin only)
app.post('/api/admin/users/:id/role', requireSuperAdmin, (req: AdminRequest, res) => {
  const { role, profileType } = req.body || {};
  if (!role || !['USER', 'ADMIN', 'SUPER_ADMIN'].includes(role)) {
    return res.status(400).json({ error: 'Valid role (USER, ADMIN, SUPER_ADMIN) is required.' });
  }
  if (profileType !== undefined && !['Student', 'Alumni', 'Admin'].includes(profileType)) {
    return res.status(400).json({ error: 'Profile type must be Student, Alumni, or Admin.' });
  }
  if (profileType && ((role === 'USER' && !['Student', 'Alumni'].includes(profileType)) || (role !== 'USER' && profileType !== 'Admin'))) {
    return res.status(400).json({ error: 'Account type and permission role do not match.' });
  }

  const target = adminStore.users.find((u) => u.id === req.params.id);
  if (!target) {
    return res.status(404).json({ error: 'User not found.' });
  }

  // Protect system creator account from demotion
  if (target.email === SUPER_ADMIN_EMAILS[0] && role !== 'SUPER_ADMIN') {
    return res.status(400).json({ error: 'Root creator account role cannot be changed from SUPER_ADMIN.' });
  }
  if (target.role === 'SUPER_ADMIN' && role !== 'SUPER_ADMIN') {
    if (activeSuperAdmins() <= 1) return res.status(409).json({ error: 'The last active Super Admin cannot be demoted.' });
  }

  const oldRole = target.role;
  const oldProfileType = target.profileType || 'Student';
  target.role = role as AdminRole;
  endSessionsOf(target.id);
  if (profileType) target.profileType = profileType;
  else if (role === 'USER' && !['Student', 'Alumni'].includes(target.profileType || '')) target.profileType = 'Student';
  else if (role !== 'USER') target.profileType = 'Admin';
  target.updatedAt = new Date().toISOString();
  persistAdminStore();

  recordAuditLog({
    actorId: req.adminUser!.id,
    actorEmail: req.adminUser!.email,
    actorRole: req.adminUser!.role,
    action: 'ROLE_MODIFIED',
    targetType: 'USER',
    targetId: target.id,
    details: `Changed account type of ${target.name} from ${oldProfileType}/${oldRole} to ${target.profileType || 'Student'}/${role}.`,
  });

  return res.json({ success: true, user: publicAdmin(target) });
});

// POST /api/admin/users/:id/status - Status change (Approve, Reject, Suspend)
app.post('/api/admin/users/:id/status', requireAdminAuth, (req: AdminRequest, res) => {
  const { status, reason } = req.body || {};
  if (!status || !['APPROVED', 'PENDING', 'REJECTED', 'SUSPENDED'].includes(status)) {
    return res.status(400).json({ error: 'Valid status (APPROVED, PENDING, REJECTED, SUSPENDED) is required.' });
  }

  const target = adminStore.users.find((u) => u.id === req.params.id);
  if (!target) {
    return res.status(404).json({ error: 'User not found.' });
  }

  if (target.role === 'SUPER_ADMIN' && req.adminUser?.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Cannot modify status of a Super Admin.' });
  }
  if (['ADMIN', 'CO_ADMIN'].includes(target.role) && req.adminUser?.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Only Super Admin can modify a central administrator account.' });
  }
  if (target.id === req.adminUser!.id && status !== 'APPROVED') {
    return res.status(409).json({ error: 'You cannot suspend your own account.' });
  }
  if (target.role === 'SUPER_ADMIN' && status !== 'APPROVED') {
    if (activeSuperAdmins() <= 1) return res.status(409).json({ error: 'The last active Super Admin cannot be suspended or deactivated.' });
  }

  const oldStatus = target.status;
  target.status = status;
  if (status !== 'APPROVED') endSessionsOf(target.id);
  target.updatedAt = new Date().toISOString();
  persistAdminStore();

  recordAuditLog({
    actorId: req.adminUser!.id,
    actorEmail: req.adminUser!.email,
    actorRole: req.adminUser!.role,
    action: `USER_STATUS_${status}`,
    targetType: 'USER',
    targetId: target.id,
    details: `Status changed from ${oldStatus} to ${status}. Reason: ${isText(reason, 500) && reason ? reason : 'Administrative action'}`,
  });

  return res.json({ success: true, user: publicAdmin(target) });
});

// DELETE /api/admin/users/:id - Delete user account
app.delete('/api/admin/users/:id', requireAdminAuth, (req: AdminRequest, res) => {
  const index = adminStore.users.findIndex((u) => u.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ error: 'User not found.' });
  }

  const target = adminStore.users[index];

  // Protected super admins
  if (target.role === 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Super Admin accounts cannot be deleted.' });
  }

  if (['ADMIN', 'CO_ADMIN'].includes(target.role) && req.adminUser?.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Only Super Admin can delete central administrator accounts.' });
  }

  const reason = isText(req.body?.reason, 500) && req.body.reason ? req.body.reason : 'Manual deletion by Admin';
  adminStore.users.splice(index, 1);
  endSessionsOf(target.id);
  persistAdminStore();

  recordAuditLog({
    actorId: req.adminUser!.id,
    actorEmail: req.adminUser!.email,
    actorRole: req.adminUser!.role,
    action: 'USER_DELETED',
    targetType: 'USER',
    targetId: target.id,
    details: `Deleted user ${target.name} (${target.email}). Reason: ${reason}`,
  });

  return res.json({ success: true, message: `User account ${target.name} deleted successfully.` });
});

// ------------------------------------------
// PROTECTED SETTINGS & AUDIT LOG APIS
// ------------------------------------------

// Public profile defaults contain only image labels and HTTPS URLs; no admin settings are exposed.
app.get('/api/profile-picture-defaults', (_req, res) => {
  const pictures = Array.isArray(adminStore.settings.defaultProfilePictures)
    ? adminStore.settings.defaultProfilePictures
    : [];
  return res.json({ success: true, pictures });
});

// GET /api/admin/settings
app.get('/api/admin/settings', requireAdminAuth, (_req, res) => {
  return res.json({ success: true, settings: adminStore.settings });
});

// POST /api/admin/settings (Super Admin only)
app.post('/api/admin/settings', requireSuperAdmin, (req: AdminRequest, res) => {
  const updates = req.body || {};
  // Only known switches are accepted; anything else in the request is ignored.
  const safeUpdates: Partial<AdminSettings> = {};
  for (const key of ['maintenanceMode', 'allowRegistrations', 'requireVerificationReview', 'allowAlumniBadges'] as const) {
    if (typeof updates[key] === 'boolean') safeUpdates[key] = updates[key];
  }

  if (updates.defaultProfilePictures !== undefined) {
    if (!Array.isArray(updates.defaultProfilePictures) || updates.defaultProfilePictures.length > 12) {
      return res.status(400).json({ error: 'Default profile pictures must be a list of at most 12 images.' });
    }

    const validatedPictures: Array<{ id: string; name: string; url: string }> = [];
    for (const picture of updates.defaultProfilePictures) {
      if (!picture || typeof picture.id !== 'string' || picture.id.length > 100 ||
          typeof picture.name !== 'string' || !picture.name.trim() || picture.name.trim().length > 50 ||
          typeof picture.url !== 'string' || picture.url.length > 2048) {
        return res.status(400).json({ error: 'Each default picture needs a name and a valid HTTPS image URL.' });
      }
      try {
        const parsedUrl = new URL(picture.url);
        if (parsedUrl.protocol !== 'https:') throw new Error('HTTPS required');
      } catch {
        return res.status(400).json({ error: 'Default picture URLs must use HTTPS.' });
      }
      validatedPictures.push({ id: picture.id, name: picture.name.trim(), url: picture.url });
    }
    safeUpdates.defaultProfilePictures = validatedPictures;
  }

  adminStore.settings = {
    ...adminStore.settings,
    ...safeUpdates,
    lastUpdated: new Date().toISOString(),
  };
  persistAdminStore();

  recordAuditLog({
    actorId: req.adminUser!.id,
    actorEmail: req.adminUser!.email,
    actorRole: req.adminUser!.role,
    action: 'SETTINGS_UPDATED',
    targetType: 'SETTINGS',
    targetId: 'global-config',
    details: 'Super Admin updated global platform configurations.',
  });

  return res.json({ success: true, settings: adminStore.settings });
});

// GET /api/admin/audit-logs
app.get('/api/admin/audit-logs', requireAdminAuth, (_req, res) => {
  return res.json({ success: true, auditLogs: adminStore.auditLogs });
});

// GET /api/admin/stats
app.get('/api/admin/stats', requireAdminAuth, (_req, res) => {
  return res.json({
    success: true,
    stats: {
      activeAdmins: adminStore.users.filter((u) => ADMIN_ROLES.includes(u.role) && u.status === 'APPROVED').length,
      pendingAdminApplications: adminStore.adminApplications.filter((item) => item.status === 'PENDING').length,
      totalAuditLogs: adminStore.auditLogs.length,
      activeSessionsCount: activeAdminSessions.size,
    },
  });
});

// Background session cleaner (every 15 minutes)
setInterval(() => {
  const now = Date.now();
  for (const [token, session] of activeAdminSessions.entries()) {
    if (now > session.expiresAt || now - session.createdAt > SESSION_MAX_MS) activeAdminSessions.delete(token);
  }
  for (const [key, bucket] of rateBuckets) if (now > bucket.resetAt) rateBuckets.delete(key);
  for (const [key, record] of loginAttempts) {
    if (now > record.lockedUntil && now - record.firstAt > LOCKOUT_MS) loginAttempts.delete(key);
  }
}, 5 * 60 * 1000).unref();

app.use('/api/', (_req, res) => res.status(404).json({ error: 'Not found.' }));

// Return safe JSON errors for malformed or oversized API request bodies.
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) return next(err);
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Request body must be valid JSON.' });
  }
  // Details stay in the server log; visitors only learn that something went wrong.
  console.error('Unhandled error:', err);
  return res.status(typeof err?.status === 'number' && err.status < 500 ? err.status : 500).json({ error: 'Something went wrong.' });
});

// Setup Vite middleware in dev or static files in production
async function startServer() {
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        // The development server can hand out any project file. These must never leave the machine.
        fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', 'data/**', '**/data/**/*.json.tmp', 'admin-database.json', '**/admin-database.json'] },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const dist = path.resolve(__dirname, 'dist');
    if (!fs.existsSync(path.join(dist, 'index.html'))) {
      throw new Error('The site has not been built yet. Run "npm run build" first.');
    }
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  // On your own computer the development server is not opened to the rest of the network.
  const host = process.env.HOST || (IS_PRODUCTION || process.env.DISABLE_HMR ? '0.0.0.0' : '127.0.0.1');
  app.listen(PORT, host, () => {
    console.log(`🚀 AlumniSphere is running at http://${host === '0.0.0.0' ? 'localhost' : host}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
