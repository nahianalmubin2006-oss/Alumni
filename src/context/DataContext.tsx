import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  addDoc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { plainKey } from '../member/belonging';
import { batchId, checkFact, departmentId, findBatch, findDepartment, readChange } from '../member/facts';
import { useAuth } from './AuthContext';
import {
  University,
  Department,
  Batch,
  AlumniRecord,
  StudentRecord,
  NewsArticle,
  ChangeRequest,
  VerificationRequest,
  ProfileClaimRequest,
  AppNotification,
  PlatformSetting,
  Role,
  UserProfile,
  UserPost,
  PostReactionType,
  ConnectionRequest,
  ConnectionStatus,
  MentorshipRequest,
  MentorshipStatus,
  MentorshipTopic,
} from '../types';
import {
  ALL_DIRECTORY_UNIVERSITIES,
  RAW_DEPARTMENT_CATALOG,
  INITIAL_ALUMNI,
  INITIAL_NEWS,
  INITIAL_PLATFORM_SETTINGS,
  INITIAL_BATCHES,
  normalizeDepartmentName,
  getUniversityLogo,
  setCustomLogo,
} from '../data/initialData';
import { webLink } from '../utils/webLink';
import { HAS_SERVER } from '../hosting';
import { LISTED_DEPARTMENT_SEEDS, VERIFIED_DEPARTMENT_SEEDS } from '../data/verifiedDepartments';

interface DataContextType {
  universities: University[];
  departments: Department[];
  batches: Batch[];
  alumni: AlumniRecord[];
  students: StudentRecord[];
  news: NewsArticle[];
  posts: UserPost[];
  changeRequests: ChangeRequest[];
  verificationRequests: VerificationRequest[];
  profileClaims: ProfileClaimRequest[];
  submitProfileClaim: (claim: Pick<ProfileClaimRequest, 'targetAlumniId' | 'targetName' | 'university' | 'department' | 'graduationYear' | 'proofUrl' | 'contact' | 'notes'>) => Promise<void>;
  answerClaim: (id: string, answer: string) => Promise<void>;
  notifications: AppNotification[];
  connectionRequests: ConnectionRequest[];
  mentorshipRequests: MentorshipRequest[];
  sendConnectionRequest: (target: {
    recipientId: string;
    recipientName: string;
    recipientEmail?: string;
    recipientRole?: Role;
    recipientPhotoUrl?: string;
    recipientUniversity?: string;
    recipientDepartment?: string;
    recipientJobRole?: string;
    recipientCompany?: string;
    recipientAlumniId?: string;
    message?: string;
  }) => Promise<void>;
  respondConnectionRequest: (requestId: string, status: 'ACCEPTED' | 'DECLINED') => Promise<void>;
  cancelConnectionRequest: (requestId: string) => Promise<void>;
  disconnectConnection: (requestId: string) => Promise<void>;
  sendMentorshipRequest: (target: {
    mentorId: string;
    mentorName: string;
    mentorRole?: Role;
    mentorPhotoUrl?: string;
    mentorUniversity?: string;
    mentorDepartment?: string;
    mentorJobRole?: string;
    mentorCompany?: string;
    mentorAlumniId?: string;
    topic: MentorshipTopic;
    message: string;
    preferredSchedule?: string;
  }) => Promise<void>;
  respondMentorshipRequest: (requestId: string, status: 'ACCEPTED' | 'DECLINED' | 'COMPLETED', feedback?: string) => Promise<void>;
  cancelMentorshipRequest: (requestId: string) => Promise<void>;
  completeMentorshipRequest: (requestId: string) => Promise<void>;
  getConnectionStatusWith: (targetIdOrAlumniId: string) => {
    status: ConnectionStatus | 'NONE';
    request?: ConnectionRequest;
    isOutgoing: boolean;
  };
  getMentorshipStatusWith: (targetIdOrAlumniId: string) => {
    status: MentorshipStatus | 'NONE';
    request?: MentorshipRequest;
    isOutgoing: boolean;
  };
  platformSettings: PlatformSetting;
  allUsers: UserProfile[];
  loadingData: boolean;

  // Interconnected dynamic statistics
  stats: {
    totalAlumni: number;
    totalStudents: number;
    totalUniversities: number;
    totalDepartments: number;
    totalCountries: number;
    totalCompanies: number;
    pendingApprovalsCount: number;
    pendingNewsCount: number;
    pendingVerificationsCount: number;
  };

  // Actions
  createPost: (post: Omit<UserPost, 'id' | 'createdAt' | 'reactions'>) => Promise<void>;
  reactToPost: (postId: string, reactionType: PostReactionType) => Promise<void>;
  deletePost: (postId: string) => Promise<void>;
  toggleFollowUniversity: (uniName: string) => Promise<void>;
  isFollowingUniversity: (uniName: string) => boolean;

  submitVerificationRequest: (req: Omit<VerificationRequest, 'id' | 'createdAt' | 'updatedAt' | 'status'>) => Promise<void>;
  submitChangeRequest: (req: Omit<ChangeRequest, 'id' | 'createdAt' | 'updatedAt' | 'status'>) => Promise<void>;
  createNewsArticle: (article: Omit<NewsArticle, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  deleteNewsArticle: (id: string, reason?: string) => Promise<void>;
  makeNewsPermanent: (id: string, actor?: { uid: string; name: string; role: Role }) => Promise<void>;
  removeNewsPermanent: (id: string) => Promise<void>;
  canUserManageArticle: (article: NewsArticle) => boolean;
  markNotificationRead: (id: string) => Promise<void>;
  clearNotifications: () => Promise<void>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

/** The news search costs money, so the server runs it only for a signed-in administrator. */
const adminHeaders = () => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${sessionStorage.getItem('alumniSphereAdminToken') || ''}`,
});

/** The parts of a university or department that a change request may touch. */
const REQUESTABLE_FIELDS = ['overview', 'location', 'website', 'shortName', 'achievements', 'description', 'established'];
function requestedChanges(newValue: string): Record<string, string> {
  const parsed = JSON.parse(newValue) as Record<string, unknown>;
  return Object.fromEntries(
    REQUESTABLE_FIELDS.filter((key) => typeof parsed[key] === 'string').map((key) => [
      key,
      key === 'website' ? webLink(parsed[key] as string) : (parsed[key] as string).slice(0, 5000),
    ])
  );
}

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, userProfile, isSuperAdmin, updateProfileData, logout } = useAuth();

  // Directory metadata is non-factual until verified; all metrics start at zero.
  const [universities, setUniversities] = useState<University[]>(() => {
    const baseline: University[] = ALL_DIRECTORY_UNIVERSITIES.map((u) => ({
      id: 'uni-' + encodeURIComponent(u.name.toLowerCase().replace(/[^a-z0-9]/g, '-')),
      name: u.name,
      type: u.type,
      location: '',
      verified: false,
      alumniCount: 0,
      studentCount: 0,
      followersCount: 0,
      departmentCount: 0,
      employmentRate: 0,
      higherStudiesRate: 0,
      countriesCount: 0,
      companiesCount: 0,
      website: '',
    }));

    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem('alumni_custom_universities');
        if (raw) {
          const customList: University[] = JSON.parse(raw);
          if (Array.isArray(customList) && customList.length > 0) {
            const map = new Map<string, University>();
            baseline.forEach((b) => map.set(b.id, b));
            customList.forEach((c) => {
              const existing =
                map.get(c.id) ||
                Array.from(map.values()).find((b) => b.name.toLowerCase() === c.name.toLowerCase());
              const finalId =
                c.id ||
                existing?.id ||
                'uni-' + encodeURIComponent(c.name.toLowerCase().replace(/[^a-z0-9]/g, '-'));
              map.set(finalId, {
                ...existing,
                ...c,
                id: finalId,
                logoUrl: c.logoUrl || existing?.logoUrl || getUniversityLogo(c.name) || '',
              });
            });
            return Array.from(map.values());
          }
        }
      } catch (e) {}
    }

    return baseline;
  });
  const [departments, setDepartments] = useState<Department[]>(() => {
    return [...VERIFIED_DEPARTMENT_SEEDS, ...LISTED_DEPARTMENT_SEEDS].map((s, idx) => ({
      id: `dept-seed-${idx}-${s.university.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${s.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}`,
      name: s.name,
      university: s.university,
      group: s.group,
      faculty: s.group,
      status: 'Active',
      verified: true,
      alumniCount: 0,
      studentCount: 0,
      employmentRate: 0,
      higherStudiesRate: 0,
      countriesCount: 0,
      companiesCount: 0,
      sourceUrl: s.sourceUrl,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }));
  });

  const [batches, setBatches] = useState<Batch[]>(INITIAL_BATCHES);
  const [alumni, setAlumni] = useState<AlumniRecord[]>(INITIAL_ALUMNI);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [news, setNews] = useState<NewsArticle[]>(INITIAL_NEWS);
  const [posts, setPosts] = useState<UserPost[]>([]);
  const [changeRequests, setChangeRequests] = useState<ChangeRequest[]>([]);
  const [verificationRequests, setVerificationRequests] = useState<VerificationRequest[]>([]);
  const [profileClaims, setProfileClaims] = useState<ProfileClaimRequest[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [connectionRequests, setConnectionRequests] = useState<ConnectionRequest[]>(() => {
    try {
      const saved = localStorage.getItem('alumnisphere_connections_cache');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [mentorshipRequests, setMentorshipRequests] = useState<MentorshipRequest[]>(() => {
    try {
      const saved = localStorage.getItem('alumnisphere_mentorship_cache');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [platformSettings, setPlatformSettings] = useState<PlatformSetting>(INITIAL_PLATFORM_SETTINGS);
  const [rawUsers, setRawUsers] = useState<UserProfile[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [loadingData, setLoadingData] = useState<boolean>(false);

  // The university and department catalogue ships with the site. Firestore holds only what an owner
  // changed, so a visit does not have to download hundreds of unchanged records.

  // Set up real-time listeners for public Firestore collections
  useEffect(() => {
    // Hydrate server custom universities & logos
    if (HAS_SERVER) fetch('/api/universities/custom')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        if (data.logos) {
          for (const [k, v] of Object.entries(data.logos)) {
            setCustomLogo(k, v as string);
          }
        }
        if (Array.isArray(data.customUniversities) && data.customUniversities.length > 0) {
          setUniversities((prev) => {
            const map = new Map<string, University>();
            for (const u of prev) map.set(u.id, u);
            for (const cu of data.customUniversities) {
              const existing =
                map.get(cu.id) ||
                Array.from(map.values()).find(
                  (u) => u.name.toLowerCase() === (cu.name || '').toLowerCase()
                );
              const finalId =
                cu.id ||
                existing?.id ||
                'uni-' + encodeURIComponent((cu.name || '').toLowerCase().replace(/[^a-z0-9]/g, '-'));

              const finalLogo = cu.logoUrl || existing?.logoUrl || getUniversityLogo(cu.name) || '';
              if (finalLogo) {
                setCustomLogo(finalId, finalLogo);
                setCustomLogo(cu.name, finalLogo);
              }

              map.set(finalId, {
                ...existing,
                ...cu,
                id: finalId,
                name: cu.name || existing?.name || '',
                shortName: cu.shortName || existing?.shortName || '',
                type: (cu.type || existing?.type || 'Public') as any,
                location: cu.location !== undefined ? cu.location : (existing?.location || ''),
                logoUrl: finalLogo,
                website: cu.website !== undefined ? cu.website : (existing?.website || ''),
                alumniCount: existing?.alumniCount || 0,
                studentCount: existing?.studentCount || 0,
                departmentCount: cu.departments?.length || existing?.departmentCount || 0,
                employmentRate: existing?.employmentRate || 0,
                overview: cu.description || cu.overview || existing?.overview || '',
                status: (cu.status || existing?.status || 'Active') as any,
              });
            }
            return Array.from(map.values());
          });
        }
        if (Array.isArray(data.customDepartments) && data.customDepartments.length > 0) {
          setDepartments((prev) => {
            const map = new Map<string, Department>();
            for (const d of prev) map.set(d.id, d);
            for (const cd of data.customDepartments) {
              map.set(cd.id, {
                id: cd.id,
                name: cd.name,
                university: cd.university,
                group: (cd.group || 'Engineering') as any,
                faculty: cd.faculty || cd.group || 'General',
                status: (cd.status || 'Active') as any,
                logoUrl: cd.logoUrl || '',
                description: cd.description || '',
                verified: true,
                alumniCount: 0,
                studentCount: 0,
                employmentRate: 0,
                higherStudiesRate: 0,
                countriesCount: 0,
                companiesCount: 0,
                createdAt: cd.createdAt || new Date().toISOString(),
                updatedAt: cd.updatedAt || new Date().toISOString(),
              });
            }
            return Array.from(map.values());
          });
        }
      })
      .catch(() => {});

    const unsubUniversities = onSnapshot(
      collection(db, 'universities'),
      (snap) => {
        const dbUnis: University[] = [];
        snap.forEach((d) => {
          const item = d.data() as University;
          const uniId = d.id || item.id;
          const logo = item.logoUrl || getUniversityLogo(item.name) || '';
          if (logo) {
            setCustomLogo(uniId, logo);
            if (item.name) setCustomLogo(item.name, logo);
          }
          dbUnis.push({ ...item, id: uniId, logoUrl: logo });
        });
        if (dbUnis.length > 0) {
          setUniversities((prev) => {
            const map = new Map<string, University>();
            for (const u of prev) map.set(u.id, u);
            for (const du of dbUnis) {
              const prevItem = map.get(du.id);
              map.set(du.id, {
                ...prevItem,
                ...du,
                logoUrl: du.logoUrl || prevItem?.logoUrl || '',
                location: du.location !== undefined && du.location !== '' ? du.location : (prevItem?.location || ''),
                website: du.website !== undefined && du.website !== '' ? du.website : (prevItem?.website || ''),
                overview: du.overview !== undefined && du.overview !== '' ? du.overview : (prevItem?.overview || ''),
              });
            }
            return Array.from(map.values());
          });
        }
      },
      (error) => {
        console.warn('Universities listener warning:', error.message);
      }
    );

    const unsubDepartments = onSnapshot(
      collection(db, 'departments'),
      (snap) => {
        const dbDepts: Department[] = [];
        snap.forEach((d) => {
          const item = d.data() as Department;
          dbDepts.push({
            ...item,
            id: d.id || item.id,
            verified: item.verified ?? true,
            status: item.status || 'Active',
          });
        });
        if (dbDepts.length > 0) {
          setDepartments((prev) => {
            const map = new Map<string, Department>();
            for (const d of prev) map.set(d.id, d);
            // A department is known by its name and university; the list that ships with the site has ids of its own.
            const keyOf = (d: Department) => `${plainKey(d.university)}|${plainKey(d.name)}`;
            const listed = new Map(prev.map((d) => [keyOf(d), d.id]));
            for (const dd of dbDepts) {
              const id = listed.get(keyOf(dd)) || dd.id;
              map.set(id, { ...map.get(id), ...dd, id });
            }
            return Array.from(map.values());
          });
        }
      },
      (error) => {
        console.warn('Departments listener warning:', error.message);
      }
    );

    const unsubAlumni = onSnapshot(
      collection(db, 'alumni'),
      (snap) => {
        const map = new Map<string, AlumniRecord>();
        // 1. Baseline directory seeds
        INITIAL_ALUMNI.forEach((a) => map.set(a.id, a));
        // 2. Real-time Firestore records override or add
        snap.forEach((d) => {
          const item = d.data() as AlumniRecord;
          map.set(d.id, { ...item, id: d.id });
        });
        setAlumni(Array.from(map.values()));
      },
      (error) => {
        console.warn('Alumni listener warning:', error.message);
      }
    );

    const unsubBatches = onSnapshot(
      collection(db, 'batches'),
      (snap) => {
        const map = new Map<string, Batch>();
        INITIAL_BATCHES.forEach((b) => map.set(b.id, b));
        snap.forEach((d) => {
          const item = d.data() as Batch;
          const listed = INITIAL_BATCHES.find((b) => b.year === item.year && plainKey(b.university) === plainKey(item.university) && plainKey(b.department) === plainKey(item.department));
          map.set(listed?.id || d.id, { ...item, id: listed?.id || d.id });
        });
        setBatches(Array.from(map.values()));
      },
      (error) => {
        console.warn('Batches listener warning:', error.message);
      }
    );

    const unsubNews = onSnapshot(
      collection(db, 'news'),
      (snap) => {
        const list: NewsArticle[] = [];
        const seenIds = new Set<string>();
        snap.forEach((d) => {
          const item = d.data() as NewsArticle;
          const articleId = d.id || item.id || `news-${Math.random().toString(36).substring(2, 9)}`;
          if (!seenIds.has(articleId)) {
            seenIds.add(articleId);
            list.push({
              ...item,
              id: articleId,
            });
          }
        });
        setNews(list.length > 0 ? list : INITIAL_NEWS);
      },
      (error) => {
        console.warn('News listener warning:', error.message);
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'platformSettings', 'global-settings'),
      (snap) => {
        if (snap.exists()) {
          setPlatformSettings({ ...INITIAL_PLATFORM_SETTINGS, ...(snap.data() as Partial<PlatformSetting>) });
        }
      },
      (error) => {
        console.warn('Settings listener warning:', error.message);
      }
    );

    const unsubPosts = onSnapshot(
      collection(db, 'posts'),
      (snap) => {
        const list: UserPost[] = [];
        snap.forEach((d) => list.push({ ...(d.data() as UserPost), id: d.id }));
        if (list.length > 0) {
          setPosts(list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
        }
      },
      (error) => {
        console.warn('Posts listener note:', error.message);
      }
    );

    // Instant local synchronization listeners across all pages
    const handleProfileUpdateEvent = (e: Event) => {
      const p = (e as CustomEvent<UserProfile>).detail;
      if (!p) return;
      const targetUid = p.uid || p.id;
      const normEmail = (p.email || '').toLowerCase().trim();

      if (p.profileType === 'Alumni') {
        // 1. Add / update in alumni
        setAlumni((prev) => {
          const map = new Map<string, AlumniRecord>();
          prev.forEach((a) => map.set(a.id, a));
          const existing =
            map.get(targetUid) ||
            Array.from(map.values()).find(
              (a) => a.userId === targetUid || (a.email && normEmail && a.email.toLowerCase().trim() === normEmail)
            );
          const id = existing?.id || targetUid;
          map.set(id, {
            ...existing,
            id,
            userId: targetUid,
            name: p.name,
            email: p.email,
            university: p.university || existing?.university || '',
            department: p.department || existing?.department || '',
            batch: p.graduationYear || existing?.batch || '2024',
            graduationYear: p.graduationYear || existing?.graduationYear || '2024',
            studentId: p.studentId || existing?.studentId || '',
            educationLevel: p.educationLevel || existing?.educationLevel || 'Undergraduate',
            jobRole: p.jobRole || existing?.jobRole || '',
            company: p.company || existing?.company || '',
            country: p.country || existing?.country || 'Bangladesh',
            city: p.city || existing?.city || '',
            bio: p.bio || existing?.bio || '',
            photoUrl: p.photoUrl || existing?.photoUrl || '',
            linkedin: p.linkedin || existing?.linkedin || '',
            isVerified: Boolean(p.isVerifiedAlumni),
            mentorshipOpen: (p as any).mentorshipOpen !== undefined ? (p as any).mentorshipOpen : (existing?.mentorshipOpen !== undefined ? existing.mentorshipOpen : true),
            skills: (p as any).skills || existing?.skills || [],
            sector: (p as any).sector || existing?.sector || '',
            specialization: (p as any).specialization || existing?.specialization || '',
            degree: (p as any).degree || existing?.degree || '',
            publicDirectoryVisible: (p as any).publicDirectoryVisible !== undefined ? (p as any).publicDirectoryVisible : (existing?.publicDirectoryVisible !== undefined ? existing.publicDirectoryVisible : true),
            coverTheme: (p as any).coverTheme || existing?.coverTheme || 'default',
            status: 'APPROVED',
            createdAt: existing?.createdAt || p.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
          return Array.from(map.values());
        });
        // 2. Remove from students if transitioned
        setStudents((prev) =>
          prev.filter(
            (s) =>
              s.id !== targetUid &&
              s.userId !== targetUid &&
              (!s.email || !normEmail || s.email.toLowerCase().trim() !== normEmail)
          )
        );
      } else if (p.profileType === 'Student') {
        // 1. Add / update in students
        setStudents((prev) => {
          const map = new Map<string, StudentRecord>();
          prev.forEach((s) => map.set(s.id, s));
          const existing =
            map.get(targetUid) ||
            Array.from(map.values()).find(
              (s) => s.userId === targetUid || (s.email && normEmail && s.email.toLowerCase().trim() === normEmail)
            );
          const id = existing?.id || targetUid;
          map.set(id, {
            ...existing,
            id,
            userId: targetUid,
            name: p.name,
            email: p.email,
            university: p.university || existing?.university || '',
            department: p.department || existing?.department || '',
            studentId: p.studentId || existing?.studentId || '',
            educationLevel: p.educationLevel || existing?.educationLevel || 'Undergraduate',
            studentYear: p.studentYear || existing?.studentYear || '',
            expectedGraduation: p.expectedGraduation || existing?.expectedGraduation || '',
            bio: p.bio || existing?.bio || '',
            photoUrl: p.photoUrl || existing?.photoUrl || '',
            status: 'APPROVED',
            createdAt: existing?.createdAt || p.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
          return Array.from(map.values());
        });
        // 2. Remove from alumni if transitioned
        setAlumni((prev) =>
          prev.filter(
            (a) =>
              a.id !== targetUid &&
              a.userId !== targetUid &&
              (!a.email || !normEmail || a.email.toLowerCase().trim() !== normEmail)
          )
        );
      }

      // 3. Immediately update allUsers state so all admin and directory displays update live
      setAllUsers((prev) => {
        const map = new Map<string, UserProfile>();
        prev.forEach((u) => map.set(u.uid || u.id, u));
        map.set(targetUid, {
          ...(map.get(targetUid) || {}),
          ...p,
          id: targetUid,
          uid: targetUid,
          updatedAt: new Date().toISOString(),
        });
        return Array.from(map.values());
      });

      // 4. Immediately update user's posts
      setPosts((prev) =>
        prev.map((post) =>
          post.userId === targetUid
            ? {
                ...post,
                authorName: p.name || post.authorName,
                authorPhotoUrl: p.photoUrl !== undefined ? p.photoUrl : post.authorPhotoUrl,
                authorUniversity: p.university || post.authorUniversity,
                authorDepartment: p.department || post.authorDepartment,
              }
            : post
        )
      );

      // 5. Ensure university is present in universities state
      if (p.university) {
        const uniName = p.university;
        setUniversities((prev) => {
          const map = new Map<string, University>();
          prev.forEach((u) => map.set(u.name.toLowerCase().trim(), u));
          const key = uniName.toLowerCase().trim();
          if (!map.has(key)) {
            const newUni: University = {
              id: 'uni-' + encodeURIComponent(key.replace(/[^a-z0-9]/g, '-')),
              name: uniName,
              type: 'Public',
              location: p.country ? `${p.city ? p.city + ', ' : ''}${p.country}` : 'Bangladesh',
              verified: false,
              alumniCount: p.profileType === 'Alumni' ? 1 : 0,
              studentCount: p.profileType === 'Student' ? 1 : 0,
              departmentCount: 1,
              followersCount: 1,
              employmentRate: 0,
              higherStudiesRate: 0,
              countriesCount: 1,
              companiesCount: p.company ? 1 : 0,
              logoUrl: getUniversityLogo(uniName) || '',
              website: '',
            };
            return [...prev, newUni];
          }
          return prev;
        });
      }
    };

    const handleUniUpdateEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ name: string; oldUniversity?: string }>).detail;
      if (!detail?.name) return;
      const key = detail.name.toLowerCase().trim();
      setUniversities((prev) => {
        if (!prev.some((u) => u.name.toLowerCase().trim() === key)) {
          const newUni: University = {
            id: 'uni-' + encodeURIComponent(key.replace(/[^a-z0-9]/g, '-')),
            name: detail.name,
            type: 'Public',
            location: 'Bangladesh',
            verified: false,
            alumniCount: 0,
            studentCount: 0,
            departmentCount: 1,
            followersCount: 1,
            employmentRate: 0,
            higherStudiesRate: 0,
            countriesCount: 1,
            companiesCount: 0,
            logoUrl: getUniversityLogo(detail.name) || '',
            website: '',
          };
          return [...prev, newUni];
        }
        return prev;
      });
    };

    window.addEventListener('alumni-profile-updated', handleProfileUpdateEvent);
    window.addEventListener('alumni-directory-updated', handleProfileUpdateEvent);
    window.addEventListener('university-updated', handleUniUpdateEvent);

    return () => {
      window.removeEventListener('alumni-profile-updated', handleProfileUpdateEvent);
      window.removeEventListener('alumni-directory-updated', handleProfileUpdateEvent);
      window.removeEventListener('university-updated', handleUniUpdateEvent);
      unsubUniversities();
      unsubDepartments();
      unsubAlumni();
      unsubBatches();
      unsubNews();
      unsubSettings();
      unsubPosts();
    };
  }, []);

  // Set up listeners for authenticated and admin collections ONLY when user is logged in
  useEffect(() => {
    if (!currentUser) {
      setStudents([]);
      setChangeRequests([]);
      setVerificationRequests([]);
      setProfileClaims([]);
      setNotifications([]);
      setRawUsers([]);
      setLoadingData(false);
      return;
    }

    const unsubStudents = onSnapshot(
      collection(db, 'students'),
      (snap) => {
        const list: StudentRecord[] = [];
        snap.forEach((d) => {
          const item = d.data() as StudentRecord;
          list.push({ ...item, id: d.id });
        });
        setStudents(list);
      },
      (error) => {
        console.warn('Students listener warning:', error.message);
      }
    );

    const changeRequestsQuery = query(collection(db, 'changeRequests'), where('requesterId', '==', currentUser.uid));
    const unsubChangeRequests = onSnapshot(
      changeRequestsQuery,
      (snap) => {
        const list: ChangeRequest[] = [];
        snap.forEach((d) => list.push({ ...(d.data() as ChangeRequest), id: d.id }));
        setChangeRequests(list);
      },
      (error) => {
        console.warn('ChangeRequests listener note:', error.message);
      }
    );

    const verificationRequestsQuery = query(collection(db, 'verificationRequests'), where('userId', '==', currentUser.uid));
    const unsubVerificationRequests = onSnapshot(
      verificationRequestsQuery,
      (snap) => {
        const list: VerificationRequest[] = [];
        snap.forEach((d) => list.push({ ...(d.data() as VerificationRequest), id: d.id }));
        setVerificationRequests(list);
      },
      (error) => {
        console.warn('VerificationRequests listener note:', error.message);
      }
    );

    const claimsQuery = query(collection(db, 'profileClaims'), where('requesterId', '==', currentUser.uid));
    const unsubProfileClaims = onSnapshot(
      claimsQuery,
      (snap) => {
        const list: ProfileClaimRequest[] = [];
        snap.forEach((d) => list.push({ ...(d.data() as ProfileClaimRequest), id: d.id }));
        setProfileClaims(list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      },
      (error) => {
        console.warn('Profile claims listener note:', error.message);
      }
    );

    const notificationsQuery = query(collection(db, 'notifications'), where('recipientId', 'in', isSuperAdmin ? [currentUser.uid, 'ADMIN'] : [currentUser.uid]));
    const unsubNotifications = onSnapshot(
      notificationsQuery,
      (snap) => {
        const list: AppNotification[] = [];
        snap.forEach((d) => list.push({ ...d.data(), id: d.id } as AppNotification));
        setNotifications(list.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1)));
      },
      (error) => {
        console.warn('Notifications listener note:', error.message);
      }
    );

    // One's own page. When an administrator closes the account, this window closes with it.
    const unsubUsers = onSnapshot(
      doc(db, 'users', currentUser.uid),
      (snap) => {
        if (snap.exists()) {
          const own = snap.data() as UserProfile;
          setRawUsers([{ ...own, uid: snap.id, id: own.id || snap.id }]);
          if (own.status === 'SUSPENDED') void logout();
        }
        setLoadingData(false);
      },
      (error) => {
        console.warn('Own account listener note:', error.message);
        setLoadingData(false);
      }
    );

    // -------------------------------------------------------------
    // Real Connection Requests Listeners
    // -------------------------------------------------------------
    let unsubConnSender = () => {};
    let unsubConnRecipient = () => {};

    const senderMap = new Map<string, ConnectionRequest>();
    const recipientMap = new Map<string, ConnectionRequest>();

    const syncMerged = () => {
      const merged = new Map<string, ConnectionRequest>();
      senderMap.forEach((v, k) => merged.set(k, v));
      recipientMap.forEach((v, k) => merged.set(k, v));
      const list = Array.from(merged.values()).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
      setConnectionRequests(list);
      try {
        localStorage.setItem('alumnisphere_connections_cache', JSON.stringify(list));
      } catch {}
    };

    unsubConnSender = onSnapshot(
      query(collection(db, 'connectionRequests'), where('senderId', '==', currentUser.uid)),
      (snap) => {
        senderMap.clear();
        snap.forEach((d) => senderMap.set(d.id, { ...d.data(), id: d.id } as ConnectionRequest));
        syncMerged();
      },
      (err) => console.warn('Conn sender listener note:', err.message)
    );

    unsubConnRecipient = onSnapshot(
      query(collection(db, 'connectionRequests'), where('recipientId', '==', currentUser.uid)),
      (snap) => {
        recipientMap.clear();
        snap.forEach((d) => recipientMap.set(d.id, { ...d.data(), id: d.id } as ConnectionRequest));
        syncMerged();
      },
      (err) => console.warn('Conn recipient listener note:', err.message)
    );

    // -------------------------------------------------------------
    // Real Mentorship Requests Listeners
    // -------------------------------------------------------------
    let unsubMentorStudent = () => {};
    let unsubMentorTarget = () => {};

    const studentMap = new Map<string, MentorshipRequest>();
    const mentorMap = new Map<string, MentorshipRequest>();

    const syncMentorMerged = () => {
      const merged = new Map<string, MentorshipRequest>();
      studentMap.forEach((v, k) => merged.set(k, v));
      mentorMap.forEach((v, k) => merged.set(k, v));
      const list = Array.from(merged.values()).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
      setMentorshipRequests(list);
      try {
        localStorage.setItem('alumnisphere_mentorship_cache', JSON.stringify(list));
      } catch {}
    };

    unsubMentorStudent = onSnapshot(
      query(collection(db, 'mentorshipRequests'), where('studentId', '==', currentUser.uid)),
      (snap) => {
        studentMap.clear();
        snap.forEach((d) => studentMap.set(d.id, { ...d.data(), id: d.id } as MentorshipRequest));
        syncMentorMerged();
      },
      (err) => console.warn('Mentor student listener note:', err.message)
    );

    unsubMentorTarget = onSnapshot(
      query(collection(db, 'mentorshipRequests'), where('mentorId', '==', currentUser.uid)),
      (snap) => {
        mentorMap.clear();
        snap.forEach((d) => mentorMap.set(d.id, { ...d.data(), id: d.id } as MentorshipRequest));
        syncMentorMerged();
      },
      (err) => console.warn('Mentor target listener note:', err.message)
    );

    return () => {
      unsubStudents();
      unsubChangeRequests();
      unsubVerificationRequests();
      unsubProfileClaims();
      unsubNotifications();
      unsubUsers();
      unsubConnSender();
      unsubConnRecipient();
      unsubMentorStudent();
      unsubMentorTarget();
    };
  }, [currentUser, isSuperAdmin]);

  // Interconnected member unification: ensure all students and alumni are always visible in all admin panels
  // and have APPROVED status with zero admin review required.
  useEffect(() => {
    const userMap = new Map<string, UserProfile>();

    // 1. Database users from users collection
    rawUsers.forEach((u) => {
      const isStudentOrAlumni = u.profileType === 'Student' || u.profileType === 'Alumni' || u.role === 'STUDENT' || u.role === 'ALUMNI';
      userMap.set(u.uid || u.id, {
        ...u,
        status: isStudentOrAlumni ? 'APPROVED' : u.status,
      });
    });

    // 2. All campus alumni records (approved by default)
    alumni.forEach((a) => {
      const key = a.userId || a.id;
      if (!userMap.has(key)) {
        userMap.set(key, {
          id: a.id,
          uid: key,
          name: a.name,
          email: a.email || '',
          role: 'ALUMNI',
          status: 'APPROVED',
          profileType: 'Alumni',
          university: a.university,
          department: a.department,
          studentId: a.studentId || '',
          graduationYear: a.graduationYear || a.batch || '',
          jobRole: a.jobRole || '',
          company: a.company || '',
          country: a.country || 'Bangladesh',
          city: a.city || '',
          bio: a.bio || '',
          photoUrl: a.photoUrl || '',
          linkedin: a.linkedin || '',
          isVerifiedAlumni: a.isVerified || false,
          createdAt: a.createdAt || new Date().toISOString(),
          updatedAt: a.updatedAt || new Date().toISOString(),
        });
      }
    });

    // 3. All registered campus students (approved by default)
    students.forEach((s) => {
      const key = s.userId || s.id;
      if (!userMap.has(key)) {
        userMap.set(key, {
          id: s.id,
          uid: key,
          name: s.name,
          email: s.email || '',
          role: 'STUDENT',
          status: 'APPROVED',
          profileType: 'Student',
          university: s.university,
          department: s.department,
          studentId: s.studentId || '',
          studentYear: s.studentYear || 'Current Student',
          educationLevel: s.educationLevel || 'Undergraduate',
          expectedGraduation: s.expectedGraduation || '',
          bio: s.bio || '',
          photoUrl: s.photoUrl || '',
          isVerifiedAlumni: false,
          createdAt: s.createdAt || new Date().toISOString(),
          updatedAt: s.updatedAt || new Date().toISOString(),
        });
      }
    });

    const unified = Array.from(userMap.values()).sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
    setAllUsers(unified);
  }, [rawUsers, alumni, students]);

  // Dynamic synchronization of university statistics across all pages:
  useEffect(() => {
    setUniversities((prev) => {
      let changed = false;
      const next = prev.map((u) => {
        const uName = (u.name || '').toLowerCase().trim();
        const liveAlumni = alumni.filter(
          (a) => (!a.status || a.status.toUpperCase() === 'APPROVED') && (a.university || '').toLowerCase().trim() === uName
        ).length;
        const liveStudents = students.filter(
          (s) => (!s.status || s.status.toUpperCase() === 'APPROVED') && (s.university || '').toLowerCase().trim() === uName
        ).length;
        const matchingDepts = new Set(
          departments.filter((d) => (d.university || '').toLowerCase().trim() === uName && d.status !== 'Inactive').map((d) => d.name)
        );
        alumni.forEach((a) => {
          if ((a.university || '').toLowerCase().trim() === uName && a.department) matchingDepts.add(a.department);
        });
        students.forEach((s) => {
          if ((s.university || '').toLowerCase().trim() === uName && s.department) matchingDepts.add(s.department);
        });

        const matchingAlumni = alumni.filter(
          (a) => (!a.status || a.status.toUpperCase() === 'APPROVED') && (a.university || '').toLowerCase().trim() === uName
        );
        const liveCountries = new Set(matchingAlumni.map((a) => a.country).filter(Boolean)).size;
        const liveCompanies = new Set(matchingAlumni.map((a) => a.company).filter(Boolean)).size;

        if (
          u.alumniCount !== liveAlumni ||
          u.studentCount !== liveStudents ||
          u.departmentCount !== matchingDepts.size ||
          u.countriesCount !== liveCountries ||
          u.companiesCount !== liveCompanies
        ) {
          changed = true;
          return {
            ...u,
            alumniCount: liveAlumni,
            studentCount: liveStudents,
            departmentCount: matchingDepts.size || u.departmentCount || 1,
            countriesCount: liveCountries || u.countriesCount || 0,
            companiesCount: liveCompanies || u.companiesCount || 0,
          };
        }
        return u;
      });
      return changed ? next : prev;
    });
  }, [alumni, students, departments]);

  // Interconnected dynamic statistics
  const stats = useMemo(() => {
    // Exclude legacy records linked to current Student profiles from alumni totals.
    const approvedAlumni = alumni.filter((a) => {
      if (a.status && a.status !== 'APPROVED') return false;
      const linkedUserId = a.userId || a.id;
      const linkedProfile = allUsers.find((user) => user.uid === linkedUserId || user.id === linkedUserId);
      return linkedProfile?.profileType !== 'Student';
    });
    // Calculate total base alumni across universities + individual dynamic approved alumni additions
    const totalAlumni = approvedAlumni.length;

    const approvedStudents = students.filter((s) => !s.status || s.status === 'APPROVED');
    const totalStudents = approvedStudents.length;

    const countries = new Set<string>();
    const companies = new Set<string>();

    approvedAlumni.forEach((a) => {
      if (a.country) countries.add(a.country);
      if (a.company) companies.add(a.company);
    });

    // Students and alumni join directly without review. Only pending administrative changes require review.
    const pendingApprovals = allUsers.filter((u) => u.status === 'PENDING' && u.profileType !== 'Student' && u.profileType !== 'Alumni').length + changeRequests.filter((c) => c.status === 'PENDING').length;
    const pendingNews = news.filter((n) => n.status === 'PENDING_APPROVAL').length;
    const pendingVerifications = verificationRequests.filter((v) => v.status === 'PENDING').length;

    return {
      totalAlumni,
      totalStudents,
      totalUniversities: universities.length,
      totalDepartments: departments.length,
      totalCountries: countries.size,
      totalCompanies: companies.size,
      pendingApprovalsCount: pendingApprovals,
      pendingNewsCount: pendingNews,
      pendingVerificationsCount: pendingVerifications,
    };
  }, [universities, departments, alumni, students, allUsers, changeRequests, news, verificationRequests]);

  const submitProfileClaim: DataContextType['submitProfileClaim'] = async (claim) => {
    if (!currentUser || !userProfile) throw new Error('Sign in first.');
    const proofUrl = claim.proofUrl.trim() ? webLink(claim.proofUrl).replace(/^http:/, 'https:') : '';
    if (claim.proofUrl.trim() && !proofUrl) throw new Error('The page must be a web address, such as linkedin.com/in/your-name.');
    if (claim.notes.trim().length < 20) throw new Error('Tell us a little more, so that we can be sure it is you.');
    const now = new Date().toISOString();
    const place = doc(db, 'profileClaims', `${currentUser.uid}_${claim.targetAlumniId}`);
    // Someone who was refused can ask again with better proof.
    if (profileClaims.some((item) => item.id === place.id)) await deleteDoc(place);
    await setDoc(place, {
      ...claim, proofUrl, notes: claim.notes.trim(), contact: claim.contact.trim(),
      requesterId: currentUser.uid, requesterName: userProfile.name, requesterEmail: currentUser.email || '',
      status: 'PENDING', createdAt: now, updatedAt: now,
    });
    await addDoc(collection(db, 'notifications'), {
      recipientId: 'ADMIN', recipientRole: 'SUPER_ADMIN', type: 'PROFILE_CLAIM', read: false, actionUrl: '/admin', createdAt: now,
      title: 'Someone asks for their profile', message: `${userProfile.name} says: I am ${claim.targetName}.`,
    }).catch(() => undefined);
  };

  const answerClaim = async (id: string, answer: string) => {
    await updateDoc(doc(db, 'profileClaims', id), { answer: answer.trim(), status: 'PENDING', updatedAt: new Date().toISOString() });
  };

  // Action: Submit Verification Request
  const submitVerificationRequest = async (req: Omit<VerificationRequest, 'id' | 'createdAt' | 'updatedAt' | 'status'>) => {
    const newReq = {
      ...req,
      status: 'PENDING' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const res = await addDoc(collection(db, 'verificationRequests'), newReq);

    // Notify admins
    await addDoc(collection(db, 'notifications'), {
      recipientId: 'ADMIN',
      recipientRole: 'SUPER_ADMIN',
      title: 'New Alumni Verification Request',
      message: `${req.userName} has submitted verification details for ${req.university} (${req.department}).`,
      type: 'VERIFICATION',
      read: false,
      actionUrl: '/admin',
      createdAt: new Date().toISOString(),
    });
  };

  // Action: Submit Change Request
  const submitChangeRequest = async (req: Omit<ChangeRequest, 'id' | 'createdAt' | 'updatedAt' | 'status'>) => {
    const newReq = {
      ...req,
      status: 'PENDING' as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const res = await addDoc(collection(db, 'changeRequests'), newReq);

    await addDoc(collection(db, 'notifications'), {
      recipientId: 'ADMIN',
      recipientRole: 'SUPER_ADMIN',
      title: `Change Request: ${req.targetTitle}`,
      message: `${req.requesterName} submitted changes for ${req.targetType} (${req.university || ''}).`,
      type: 'CHANGE_REQUEST',
      read: false,
      actionUrl: '/admin',
      createdAt: new Date().toISOString(),
    });
  };

  // Live News Actions
  const createNewsArticle = async (article: Omit<NewsArticle, 'id' | 'createdAt' | 'updatedAt'>) => {
    const docId = `news-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const newArt = {
      ...article,
      id: docId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      publishedAt: article.status === 'PUBLISHED' ? new Date().toISOString() : undefined,
    };
    const res = await addDoc(collection(db, 'news'), newArt);

    if (article.status === 'PENDING_APPROVAL') {
      await addDoc(collection(db, 'notifications'), {
        recipientId: 'ADMIN',
        recipientRole: 'SUPER_ADMIN',
        title: 'News Article Submitted for Approval',
        message: `"${article.title}" by ${article.authorName} is waiting for review.`,
        type: 'NEWS',
        read: false,
        actionUrl: '/admin',
        createdAt: new Date().toISOString(),
      });
    }
  };

  const deleteNewsArticle = async (id: string, reason?: string) => {
    const targetArticle = news.find((n) => n.id === id);
    await deleteDoc(doc(db, 'news', id));
  };

  const makeNewsPermanent = async (
    id: string,
    actor?: { uid: string; name: string; role: Role }
  ) => {
    const artDoc = doc(db, 'news', id);
    const targetArticle = news.find((n) => n.id === id);
    const adminUser = actor || {
      uid: currentUser?.uid || 'admin',
      name: userProfile?.name || 'Authorized Admin',
      role: (userProfile?.role as Role) || 'SUPER_ADMIN',
    };

    await updateDoc(artDoc, {
      isPermanent: true,
      expiresAt: null as any,
      permanentBy: {
        userId: adminUser.uid,
        userName: adminUser.name,
        role: adminUser.role,
        at: new Date().toISOString(),
      },
      updatedAt: new Date().toISOString(),
    });
  };

  const removeNewsPermanent = async (id: string) => {
    const artDoc = doc(db, 'news', id);
    const targetArticle = news.find((n) => n.id === id);
    const tenDaysLater = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();

    await updateDoc(artDoc, {
      isPermanent: false,
      expiresAt: tenDaysLater,
      permanentBy: null as any,
      updatedAt: new Date().toISOString(),
    });
  };

  // The owner can take a story away where it stands. Other administrators do it in the panel.
  const canUserManageArticle = (_article: NewsArticle): boolean => isSuperAdmin;


  const markNotificationRead = async (id: string) => {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  };

  const clearNotifications = async () => {
    const userNotifs = notifications.filter(
      (n) => n.recipientId === currentUser?.uid || (isSuperAdmin && n.recipientId === 'ADMIN')
    );
    for (const n of userNotifs) {
      await updateDoc(doc(db, 'notifications', n.id), { read: true });
    }
  };

  // Post creation and community interaction
  const createPost = async (postData: Omit<UserPost, 'id' | 'createdAt' | 'reactions'>) => {
    const tempId = 'post-' + Date.now();
    const newPost: UserPost = {
      ...postData,
      id: tempId,
      createdAt: new Date().toISOString(),
      reactions: {
        like: [],
        love: [],
        scholar: [],
        insightful: [],
        celebrate: [],
      },
    };

    setPosts((prev) => [newPost, ...prev]);

    try {
      const docRef = await addDoc(collection(db, 'posts'), {
        userId: newPost.userId,
        authorName: newPost.authorName,
        authorRole: newPost.authorRole,
        authorUniversity: newPost.authorUniversity || '',
        authorDepartment: newPost.authorDepartment || '',
        authorPhotoUrl: newPost.authorPhotoUrl || '',
        content: newPost.content,
        imageUrl: newPost.imageUrl || '',
        createdAt: newPost.createdAt,
        reactions: newPost.reactions,
      });
      setPosts((prev) => prev.map((p) => (p.id === tempId ? { ...p, id: docRef.id } : p)));
    } catch (err) {
      console.warn('Post created locally, remote sync pending:', err);
    }
  };

  const reactToPost = async (postId: string, reactionType: PostReactionType) => {
    const userId = currentUser?.uid || (userProfile?.email ? 'usr-' + userProfile.email : 'guest-user');

    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const currentList = p.reactions?.[reactionType] || [];
        const hasReacted = currentList.includes(userId);
        const updatedList = hasReacted
          ? currentList.filter((id) => id !== userId)
          : [...currentList, userId];

        return {
          ...p,
          reactions: {
            ...p.reactions,
            [reactionType]: updatedList,
          },
        };
      })
    );

    try {
      const targetPost = posts.find((p) => p.id === postId);
      if (!targetPost) return;
      const currentList = targetPost.reactions?.[reactionType] || [];
      const hasReacted = currentList.includes(userId);
      const updatedList = hasReacted
        ? currentList.filter((id) => id !== userId)
        : [...currentList, userId];

      const postDocRef = doc(db, 'posts', postId);
      await updateDoc(postDocRef, {
        [`reactions.${reactionType}`]: updatedList,
      });
    } catch (err) {
      console.warn('Reaction saved locally:', err);
    }
  };

  const deletePost = async (postId: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    try {
      await deleteDoc(doc(db, 'posts', postId));
    } catch (err) {
      console.warn('Post deleted locally:', err);
    }
  };

  const isFollowingUniversity = (uniName: string): boolean => {
    if (!userProfile?.followedUniversities) return false;
    return userProfile.followedUniversities.some(
      (u) => u.toLowerCase() === uniName.toLowerCase()
    );
  };

  const toggleFollowUniversity = async (uniName: string) => {
    if (!currentUser || !userProfile) return;
    const currentList = userProfile.followedUniversities || [];
    const isFollowing = currentList.some((u) => u.toLowerCase() === uniName.toLowerCase());

    const updatedList = isFollowing
      ? currentList.filter((u) => u.toLowerCase() !== uniName.toLowerCase())
      : [...currentList, uniName];

    // Optimistically update university followersCount
    setUniversities((prev) =>
      prev.map((u) => {
        if (u.name.toLowerCase() === uniName.toLowerCase()) {
          const currentCount = u.followersCount || 1200;
          return {
            ...u,
            followersCount: isFollowing ? Math.max(0, currentCount - 1) : currentCount + 1,
          };
        }
        return u;
      })
    );

    try {
      await updateProfileData({ followedUniversities: updatedList });
    } catch (err) {
      console.warn('Follow state updated locally:', err);
    }
  };

  // --------------------------------------------------------------------------
  // Real Alumni Networking & Mentorship Engine
  // --------------------------------------------------------------------------

  const getConnectionStatusWith = (targetIdOrAlumniId: string) => {
    if (!currentUser || !targetIdOrAlumniId) {
      return { status: 'NONE' as const, request: undefined, isOutgoing: false };
    }
    const cleanTarget = targetIdOrAlumniId.trim().toLowerCase();
    const req = connectionRequests.find((r) => {
      const isSender = r.senderId.toLowerCase() === currentUser.uid.toLowerCase();
      const isRecipient = r.recipientId.toLowerCase() === currentUser.uid.toLowerCase();
      if (!isSender && !isRecipient) return false;

      const otherId = isSender ? r.recipientId : r.senderId;
      const otherAlumniId = isSender ? r.recipientAlumniId : r.senderAlumniId;

      return (
        (otherId && otherId.toLowerCase() === cleanTarget) ||
        (otherAlumniId && otherAlumniId.toLowerCase() === cleanTarget)
      );
    });

    if (!req || req.status === 'CANCELLED') {
      return { status: 'NONE' as const, request: undefined, isOutgoing: false };
    }

    return {
      status: req.status,
      request: req,
      isOutgoing: req.senderId.toLowerCase() === currentUser.uid.toLowerCase(),
    };
  };

  const getMentorshipStatusWith = (targetIdOrAlumniId: string) => {
    if (!currentUser || !targetIdOrAlumniId) {
      return { status: 'NONE' as const, request: undefined, isOutgoing: false };
    }
    const cleanTarget = targetIdOrAlumniId.trim().toLowerCase();
    const req = mentorshipRequests.find((r) => {
      const isStudent = r.studentId.toLowerCase() === currentUser.uid.toLowerCase();
      const isMentor = r.mentorId.toLowerCase() === currentUser.uid.toLowerCase();
      if (!isStudent && !isMentor) return false;

      const otherId = isStudent ? r.mentorId : r.studentId;
      const otherAlumniId = r.mentorAlumniId;

      return (
        (otherId && otherId.toLowerCase() === cleanTarget) ||
        (otherAlumniId && otherAlumniId.toLowerCase() === cleanTarget)
      );
    });

    if (!req || req.status === 'CANCELLED') {
      return { status: 'NONE' as const, request: undefined, isOutgoing: false };
    }

    return {
      status: req.status,
      request: req,
      isOutgoing: req.studentId.toLowerCase() === currentUser.uid.toLowerCase(),
    };
  };

  const sendConnectionRequest = async (target: {
    recipientId: string;
    recipientName: string;
    recipientEmail?: string;
    recipientRole?: Role;
    recipientPhotoUrl?: string;
    recipientUniversity?: string;
    recipientDepartment?: string;
    recipientJobRole?: string;
    recipientCompany?: string;
    recipientAlumniId?: string;
    message?: string;
  }) => {
    if (!currentUser) throw new Error('Authentication required to send connection request.');
    if (
      currentUser.uid.toLowerCase() === target.recipientId.toLowerCase() ||
      (userProfile?.id && userProfile.id.toLowerCase() === target.recipientId.toLowerCase())
    ) {
      throw new Error('You cannot send a connection request to yourself.');
    }

    // Check duplicate
    const existing = connectionRequests.find(
      (r) =>
        ((r.senderId.toLowerCase() === currentUser.uid.toLowerCase() && r.recipientId.toLowerCase() === target.recipientId.toLowerCase()) ||
          (r.recipientId.toLowerCase() === currentUser.uid.toLowerCase() && r.senderId.toLowerCase() === target.recipientId.toLowerCase())) &&
        (r.status === 'PENDING' || r.status === 'ACCEPTED')
    );
    if (existing) {
      throw new Error(
        existing.status === 'ACCEPTED'
          ? 'You are already connected with this member.'
          : 'A connection request between you and this member is already pending.'
      );
    }

    const docId = `conn_${currentUser.uid}_${target.recipientId}`;
    const now = new Date().toISOString();
    const newReq: ConnectionRequest = {
      id: docId,
      senderId: currentUser.uid,
      senderName: userProfile?.name || currentUser.displayName || 'AlumniSphere Member',
      senderEmail: userProfile?.email || currentUser.email || '',
      senderRole: userProfile?.role || 'STUDENT',
      senderPhotoUrl: userProfile?.photoUrl,
      senderUniversity: userProfile?.university,
      senderDepartment: userProfile?.department,
      senderJobRole: userProfile?.jobRole,
      senderCompany: userProfile?.company,
      recipientId: target.recipientId,
      recipientName: target.recipientName,
      recipientRole: target.recipientRole,
      recipientPhotoUrl: target.recipientPhotoUrl,
      recipientUniversity: target.recipientUniversity,
      recipientDepartment: target.recipientDepartment,
      recipientJobRole: target.recipientJobRole,
      recipientCompany: target.recipientCompany,
      recipientAlumniId: target.recipientAlumniId,
      status: 'PENDING',
      message: (target.message || '').slice(0, 300).trim(),
      createdAt: now,
      updatedAt: now,
    };

    // Optimistically update
    setConnectionRequests((prev) => [newReq, ...prev.filter((r) => r.id !== docId)]);

    // Persist to Firestore
    try {
      await setDoc(doc(db, 'connectionRequests', docId), newReq);
      // Dispatch notification
      await addDoc(collection(db, 'notifications'), {
        recipientId: target.recipientId,
        title: 'New Connection Request',
        message: `${newReq.senderName} would like to connect with you.`,
        type: 'CONNECTION',
        read: false,
        actionUrl: 'network',
        createdAt: now,
      });
    } catch (err: any) {
      console.warn('Firestore connection request note:', err.message);
    }

  };

  const respondConnectionRequest = async (requestId: string, status: 'ACCEPTED' | 'DECLINED') => {
    if (!currentUser) throw new Error('Authentication required.');
    const req = connectionRequests.find((r) => r.id === requestId);
    if (!req) throw new Error('Connection request not found.');

    const isRecipient =
      req.recipientId.toLowerCase() === currentUser.uid.toLowerCase() ||
      (userProfile?.email && req.recipientEmail?.toLowerCase() === userProfile.email.toLowerCase()) ||
      isSuperAdmin;

    if (!isRecipient) {
      throw new Error('Unauthorized: only the recipient can accept or decline this request.');
    }

    if (req.status !== 'PENDING') {
      throw new Error(`Cannot respond to a request with status ${req.status}.`);
    }

    const now = new Date().toISOString();
    const updated: ConnectionRequest = {
      ...req,
      status,
      updatedAt: now,
      respondedAt: now,
    };

    setConnectionRequests((prev) => prev.map((r) => (r.id === requestId ? updated : r)));

    try {
      await updateDoc(doc(db, 'connectionRequests', requestId), {
        status,
        updatedAt: now,
        respondedAt: now,
      });
      // Send notification to sender
      await addDoc(collection(db, 'notifications'), {
        recipientId: req.senderId,
        title: status === 'ACCEPTED' ? 'Connection Request Accepted' : 'Connection Request Update',
        message: `${req.recipientName} ${status === 'ACCEPTED' ? 'accepted your connection request!' : 'declined your connection request.'}`,
        type: 'CONNECTION',
        read: false,
        actionUrl: 'network',
        createdAt: now,
      });
    } catch (err: any) {
      console.warn('Firestore connection response note:', err.message);
    }

  };

  const cancelConnectionRequest = async (requestId: string) => {
    if (!currentUser) throw new Error('Authentication required.');
    const req = connectionRequests.find((r) => r.id === requestId);
    if (!req) throw new Error('Connection request not found.');

    const isSender =
      req.senderId.toLowerCase() === currentUser.uid.toLowerCase() ||
      (userProfile?.email && req.senderEmail?.toLowerCase() === userProfile.email.toLowerCase()) ||
      isSuperAdmin;

    if (!isSender) {
      throw new Error('Unauthorized: only the sender can cancel this request.');
    }

    const now = new Date().toISOString();
    setConnectionRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, status: 'CANCELLED', updatedAt: now } : r)));

    try {
      await updateDoc(doc(db, 'connectionRequests', requestId), {
        status: 'CANCELLED',
        updatedAt: now,
      });
    } catch (err: any) {
      console.warn('Firestore cancel connection note:', err.message);
    }

  };

  const disconnectConnection = async (requestId: string) => {
    if (!currentUser) throw new Error('Authentication required.');
    const req = connectionRequests.find((r) => r.id === requestId);
    if (!req) throw new Error('Connection not found.');

    const isParty =
      req.senderId.toLowerCase() === currentUser.uid.toLowerCase() ||
      req.recipientId.toLowerCase() === currentUser.uid.toLowerCase() ||
      isSuperAdmin;

    if (!isParty) {
      throw new Error('Unauthorized: you are not a party to this connection.');
    }

    const now = new Date().toISOString();
    setConnectionRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, status: 'CANCELLED', updatedAt: now } : r)));

    try {
      await updateDoc(doc(db, 'connectionRequests', requestId), {
        status: 'CANCELLED',
        updatedAt: now,
      });
    } catch (err: any) {
      console.warn('Firestore disconnect note:', err.message);
    }

  };

  const sendMentorshipRequest = async (target: {
    mentorId: string;
    mentorName: string;
    mentorRole?: Role;
    mentorPhotoUrl?: string;
    mentorUniversity?: string;
    mentorDepartment?: string;
    mentorJobRole?: string;
    mentorCompany?: string;
    mentorAlumniId?: string;
    topic: MentorshipTopic;
    message: string;
    preferredSchedule?: string;
  }) => {
    if (!currentUser) throw new Error('Authentication required.');
    if (
      currentUser.uid.toLowerCase() === target.mentorId.toLowerCase() ||
      (userProfile?.id && userProfile.id.toLowerCase() === target.mentorId.toLowerCase())
    ) {
      throw new Error('You cannot request mentorship from yourself.');
    }

    if (!target.message || target.message.trim().length < 20) {
      throw new Error('Please provide a clear purpose or message of at least 20 characters.');
    }

    const existingPending = mentorshipRequests.find(
      (r) =>
        r.studentId.toLowerCase() === currentUser.uid.toLowerCase() &&
        r.mentorId.toLowerCase() === target.mentorId.toLowerCase() &&
        r.status === 'PENDING'
    );
    if (existingPending) {
      throw new Error('You already have a pending mentorship request to this mentor. Please wait for their response.');
    }

    const docId = `mentor_${currentUser.uid}_${target.mentorId}_${Date.now()}`;
    const now = new Date().toISOString();
    const newReq: MentorshipRequest = {
      id: docId,
      studentId: currentUser.uid,
      studentName: userProfile?.name || currentUser.displayName || 'Student Mentee',
      studentEmail: userProfile?.email || currentUser.email || '',
      studentRole: userProfile?.role || 'STUDENT',
      studentPhotoUrl: userProfile?.photoUrl,
      studentUniversity: userProfile?.university,
      studentDepartment: userProfile?.department,
      studentGraduation: userProfile?.graduationYear || userProfile?.expectedGraduation,
      studentBio: userProfile?.bio,
      mentorId: target.mentorId,
      mentorName: target.mentorName,
      mentorRole: target.mentorRole,
      mentorPhotoUrl: target.mentorPhotoUrl,
      mentorUniversity: target.mentorUniversity,
      mentorDepartment: target.mentorDepartment,
      mentorJobRole: target.mentorJobRole,
      mentorCompany: target.mentorCompany,
      mentorAlumniId: target.mentorAlumniId,
      topic: target.topic,
      message: target.message.trim().slice(0, 1000),
      preferredSchedule: target.preferredSchedule,
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
    };

    setMentorshipRequests((prev) => [newReq, ...prev]);

    try {
      await setDoc(doc(db, 'mentorshipRequests', docId), newReq);
      await addDoc(collection(db, 'notifications'), {
        recipientId: target.mentorId,
        title: 'New Mentorship Request',
        message: `${newReq.studentName} requested mentorship on "${newReq.topic}".`,
        type: 'MENTORSHIP',
        read: false,
        actionUrl: 'network',
        createdAt: now,
      });
    } catch (err: any) {
      console.warn('Firestore mentorship request note:', err.message);
    }

  };

  const respondMentorshipRequest = async (
    requestId: string,
    status: 'ACCEPTED' | 'DECLINED' | 'COMPLETED',
    feedback?: string
  ) => {
    if (!currentUser) throw new Error('Authentication required.');
    const req = mentorshipRequests.find((r) => r.id === requestId);
    if (!req) throw new Error('Mentorship request not found.');

    const isMentor =
      req.mentorId.toLowerCase() === currentUser.uid.toLowerCase() ||
      isSuperAdmin;

    if (!isMentor) {
      throw new Error('Unauthorized: only the mentor can respond to this request.');
    }

    const now = new Date().toISOString();
    const updated: MentorshipRequest = {
      ...req,
      status,
      feedback: feedback ? feedback.trim().slice(0, 1000) : req.feedback,
      updatedAt: now,
      respondedAt: now,
    };

    setMentorshipRequests((prev) => prev.map((r) => (r.id === requestId ? updated : r)));

    try {
      await updateDoc(doc(db, 'mentorshipRequests', requestId), {
        status,
        feedback: updated.feedback || '',
        updatedAt: now,
        respondedAt: now,
      });
      await addDoc(collection(db, 'notifications'), {
        recipientId: req.studentId,
        title: status === 'ACCEPTED' ? 'Mentorship Request Accepted!' : status === 'COMPLETED' ? 'Mentorship Completed' : 'Mentorship Request Update',
        message: `${req.mentorName} ${status === 'ACCEPTED' ? 'accepted your mentorship request!' : status === 'COMPLETED' ? 'marked your mentorship as completed!' : 'declined your mentorship request.'}${feedback ? ` Note: "${feedback}"` : ''}`,
        type: 'MENTORSHIP',
        read: false,
        actionUrl: 'network',
        createdAt: now,
      });
    } catch (err: any) {
      console.warn('Firestore mentorship response note:', err.message);
    }

  };

  const cancelMentorshipRequest = async (requestId: string) => {
    if (!currentUser) throw new Error('Authentication required.');
    const req = mentorshipRequests.find((r) => r.id === requestId);
    if (!req) throw new Error('Mentorship request not found.');

    const isStudent =
      req.studentId.toLowerCase() === currentUser.uid.toLowerCase() ||
      (userProfile?.email && req.studentEmail?.toLowerCase() === userProfile.email.toLowerCase()) ||
      isSuperAdmin;

    if (!isStudent) {
      throw new Error('Unauthorized: only the student can cancel this request.');
    }

    const now = new Date().toISOString();
    setMentorshipRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, status: 'CANCELLED', updatedAt: now } : r)));

    try {
      await updateDoc(doc(db, 'mentorshipRequests', requestId), {
        status: 'CANCELLED',
        updatedAt: now,
      });
    } catch (err: any) {
      console.warn('Firestore cancel mentorship note:', err.message);
    }

  };

  const completeMentorshipRequest = async (requestId: string) => {
    return respondMentorshipRequest(requestId, 'COMPLETED');
  };

  return (
    <DataContext.Provider
      value={{
        universities,
        departments,
        batches,
        alumni,
        students,
        news,
        posts,
        changeRequests,
        verificationRequests,
        profileClaims,
        submitProfileClaim,
        answerClaim,
        notifications,
        connectionRequests,
        mentorshipRequests,
        sendConnectionRequest,
        respondConnectionRequest,
        cancelConnectionRequest,
        disconnectConnection,
        sendMentorshipRequest,
        respondMentorshipRequest,
        cancelMentorshipRequest,
        completeMentorshipRequest,
        getConnectionStatusWith,
        getMentorshipStatusWith,
        platformSettings,
        allUsers,
        loadingData,
        stats,
        createPost,
        reactToPost,
        deletePost,
        toggleFollowUniversity,
        isFollowingUniversity,
        submitVerificationRequest,
        submitChangeRequest,
        createNewsArticle,
        deleteNewsArticle,
        makeNewsPermanent,
        removeNewsPermanent,
        canUserManageArticle,
        markNotificationRead,
        clearNotifications,
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
};
