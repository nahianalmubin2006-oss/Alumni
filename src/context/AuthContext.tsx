import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  collection,
  addDoc,
  getDocs,
  query,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase';
import { UserProfile, Role, ProfileType } from '../types';
import { INITIAL_ALUMNI } from '../data/initialData';
import { webLink } from '../utils/webLink';

// Sign-up details wait here while Google's popup is open. Kept in memory only: a password or
// personal details must never be left behind in the browser's storage.
const pendingRegistrationCache = new Map<string, Partial<RegisterUserData>>();

interface RegisterUserData {
  name: string;
  email: string;
  password?: string;
  profileType: ProfileType;
  university: string;
  department: string;
  studentId?: string;
  educationLevel?: string;
  studentYear?: string;
  expectedGraduation?: string;
  graduationYear?: string;
  jobRole?: string;
  company?: string;
  country?: string;
  city?: string;
  bio?: string;
  photoUrl?: string;
  linkedin?: string;
}

interface AuthContextType {
  currentUser: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  effectiveRole: Role;
  isSuperAdmin: boolean;
  isUniversityAdmin: boolean;
  isDepartmentAdmin: boolean;
  simulatedRole: Role | null;
  setSimulatedRole: (role: Role | null) => void;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerUser: (data: RegisterUserData) => Promise<void>;
  sendVerificationEmail: () => Promise<void>;
  loginWithGoogle: (prefilledData?: Partial<RegisterUserData>) => Promise<void>;
  logout: () => Promise<void>;
  resetPasswordWithEmail: (email: string) => Promise<void>;
  updateProfileData: (data: Partial<UserProfile>) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Super admin email constants
export const SUPER_ADMIN_EMAILS = [
  'nahianalmubin2006@gmail.com',
  'nahianalmubin212528@gmail.com',
  'nahianalmubin2@gmail.com',
];

export const isSuperAdminEmail = (email?: string | null): boolean => {
  if (!email) return false;
  return SUPER_ADMIN_EMAILS.some((adminEmail) => adminEmail.toLowerCase() === email.toLowerCase());
};

// Client-side Super Admin UI requires a verified Firebase email identity.
// Firestore Rules and the server independently enforce the same trust boundary.
const isTrustedSuperAdmin = (user: User | null | undefined): boolean =>
  Boolean(user?.emailVerified && isSuperAdminEmail(user.email));

export const SUPER_ADMIN_EMAIL = 'nahianalmubin2006@gmail.com';

const BLOCKED_MESSAGE = 'This account has been suspended. Contact the site administrator if you think this is a mistake.';

/** Facts an administrator checked before giving the verified badge. Changing one removes the badge. */
const VERIFIED_FACTS: Array<keyof UserProfile> = ['name', 'university', 'department', 'graduationYear', 'profileType'];

/** What everyone may see. Email address and student ID are left out on purpose. */
function directoryRecord(profile: UserProfile): Record<string, unknown> {
  const shared = {
    id: profile.uid,
    userId: profile.uid,
    name: profile.name || '',
    university: profile.university || '',
    department: profile.department || '',
    educationLevel: profile.educationLevel || 'Undergraduate',
    bio: profile.bio || '',
    photoUrl: profile.photoUrl || '',
    updatedAt: new Date().toISOString(),
  };
  if (profile.profileType === 'Student') {
    return { ...shared, studentYear: profile.studentYear || '', expectedGraduation: profile.expectedGraduation || '' };
  }
  return {
    ...shared,
    batch: profile.graduationYear || '',
    graduationYear: profile.graduationYear || '',
    jobRole: profile.jobRole || '',
    company: profile.company || '',
    country: profile.country || '',
    city: profile.city || '',
    linkedin: webLink(profile.linkedin),
    isVerified: Boolean(profile.isVerifiedAlumni),
    mentorshipOpen: profile.mentorshipOpen !== false,
    skills: profile.skills || [],
    sector: profile.sector || '',
    specialization: profile.specialization || '',
    degree: profile.degree || '',
    publicDirectoryVisible: true,
    coverTheme: profile.coverTheme || 'default',
  };
}

/** Creates or refreshes someone's row in the public lists, or takes it away when they chose to be hidden. */
async function syncDirectory(profile: UserProfile): Promise<void> {
  if (profile.profileType !== 'Student' && profile.profileType !== 'Alumni') return;
  const mine = profile.profileType === 'Alumni' ? 'alumni' : 'students';
  const other = mine === 'alumni' ? 'students' : 'alumni';
  const uid = profile.uid;
  await deleteDoc(doc(db, other, uid)).catch(() => {});

  // Older records that were claimed can have a different document id.
  const owned = await getDocs(query(collection(db, mine), where('userId', '==', uid)));
  if (profile.publicDirectoryVisible === false) {
    await Promise.all(owned.docs.map((item) => deleteDoc(item.ref)));
    return;
  }
  if (!profile.university || !profile.department) return;

  const record = directoryRecord(profile);
  const { id, userId, ...details } = record;
  await Promise.all(
    owned.docs.map((item) => updateDoc(item.ref, { ...details, email: deleteField(), studentId: deleteField() }))
  );
  if (owned.empty) {
    await setDoc(doc(db, mine, uid), { ...record, status: 'APPROVED', createdAt: new Date().toISOString() });
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [simulatedRole, setSimulatedRole] = useState<Role | null>(null);
  const isRegisteringRef = useRef<boolean>(false);

  const fetchOrCreateUserProfile = async (user: User): Promise<UserProfile> => {
    const userDocRef = doc(db, 'users', user.uid);
    const email = (user.email || '').toLowerCase().trim();
    const trustedOwner = isTrustedSuperAdmin(user);
    const now = new Date().toISOString();
    const pending = pendingRegistrationCache.get(user.uid) || pendingRegistrationCache.get(email);

    const snap = await getDoc(userDocRef);
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      if (data.status === 'SUSPENDED' || data.status === 'REJECTED') throw new Error(BLOCKED_MESSAGE);

      // The account existed without a university, and the sign-up form has just supplied one.
      if (!data.university && pending?.university && pending.department && pending.profileType) {
        const details = {
          university: pending.university,
          department: pending.department,
          profileType: pending.profileType,
          role: (trustedOwner ? data.role : pending.profileType === 'Alumni' ? 'ALUMNI' : 'STUDENT') as Role,
          studentId: pending.studentId || '',
          educationLevel: pending.educationLevel || 'Undergraduate',
          studentYear: pending.studentYear || '',
          expectedGraduation: pending.expectedGraduation || '',
          graduationYear: pending.graduationYear || '',
          updatedAt: now,
        };
        const updated = { ...data, ...details };
        await updateDoc(userDocRef, details);
        await syncDirectory(updated).catch((error) => console.warn('Directory update failed:', error));
        return updated;
      }
      return data.status === 'PENDING' && (data.profileType === 'Student' || data.profileType === 'Alumni')
        ? { ...data, status: 'APPROVED' }
        : data;
    }

    // First sign-in. A listed record fills in the details only for someone who owns that email address.
    const listed = user.emailVerified && email
      ? INITIAL_ALUMNI.find((a) => a.email?.toLowerCase().trim() === email)
      : undefined;
    const profileType: ProfileType = trustedOwner ? 'Admin' : pending?.profileType || (listed ? 'Alumni' : 'Student');
    // Without an answer about studying or graduated, university stays empty so the setup form asks.
    const answered = Boolean(pending?.profileType || listed);
    const profile: UserProfile = {
      id: user.uid,
      uid: user.uid,
      email: user.email || '',
      name: (pending?.name || user.displayName || listed?.name || email.split('@')[0] || 'Member').slice(0, 120),
      role: trustedOwner ? 'SUPER_ADMIN' : profileType === 'Alumni' ? 'ALUMNI' : 'STUDENT',
      status: 'APPROVED',
      profileType,
      university: (answered && (pending?.university || listed?.university)) || '',
      department: (answered && (pending?.department || listed?.department)) || '',
      studentId: pending?.studentId || listed?.studentId || '',
      educationLevel: pending?.educationLevel || listed?.educationLevel || 'Undergraduate',
      studentYear: pending?.studentYear || '',
      expectedGraduation: pending?.expectedGraduation || '',
      graduationYear: pending?.graduationYear || listed?.graduationYear || '',
      jobRole: pending?.jobRole || listed?.jobRole || '',
      company: pending?.company || listed?.company || '',
      country: pending?.country || listed?.country || 'Bangladesh',
      city: pending?.city || listed?.city || '',
      bio: pending?.bio || listed?.bio || '',
      photoUrl: pending?.photoUrl || user.photoURL || '',
      linkedin: webLink(pending?.linkedin || listed?.linkedin),
      isVerifiedAlumni: false,
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(userDocRef, profile);
    await syncDirectory(profile).catch((error) => console.warn('Directory update failed:', error));
    if (profile.university) {
      await addDoc(collection(db, 'notifications'), {
        recipientId: 'ADMIN',
        recipientRole: 'SUPER_ADMIN',
        title: `New ${profileType} joined`,
        message: `${profile.name} joined from ${profile.university} (${profile.department}).`,
        type: 'ACCOUNT',
        read: false,
        actionUrl: '/admin',
        createdAt: now,
      }).catch(() => {});
    }
    return profile;
  };

  const announceProfile = (profile: UserProfile, oldUniversity?: string) => {
    window.dispatchEvent(new CustomEvent('alumni-profile-updated', { detail: profile }));
    if (profile.university) {
      window.dispatchEvent(new CustomEvent('university-updated', { detail: { name: profile.university, oldUniversity } }));
    }
  };

  /** Loads the member's profile, or signs them out again when that is not allowed. */
  const openSession = async (user: User): Promise<UserProfile> => {
    try {
      // Right after someone confirms their email, the saved token still says they have not.
      if (user.emailVerified && (await user.getIdTokenResult()).claims.email_verified !== true) await user.getIdToken(true);
      const profile = await fetchOrCreateUserProfile(user);
      setCurrentUser(user);
      setUserProfile(profile);
      return profile;
    } catch (error) {
      await signOut(auth).catch(() => {});
      setCurrentUser(null);
      setUserProfile(null);
      throw error;
    } finally {
      pendingRegistrationCache.clear();
    }
  };

  useEffect(() => {
    // Earlier versions kept sign-up details and a second login in the browser. Clear what they left.
    ['alumniSphereSyntheticSession', 'alumni_internal_token', 'alumni_internal_user', 'alumni_pending_signup'].forEach(
      (key) => localStorage.removeItem(key)
    );
    Object.keys(sessionStorage)
      .filter((key) => key.startsWith('alumni_pending_'))
      .forEach((key) => sessionStorage.removeItem(key));

    return onAuthStateChanged(auth, async (user) => {
      if (isRegisteringRef.current) return;
      if (user) {
        await openSession(user).catch((error) => console.warn('Could not open the session:', error));
      } else {
        setCurrentUser(null);
        setUserProfile(null);
      }
      setLoading(false);
    });
  }, []);

  const refreshProfile = async () => {
    if (currentUser) {
      const p = await fetchOrCreateUserProfile(currentUser);
      setUserProfile(p);
    }
  };

  const loginWithEmail = async (email: string, password: string) => {
    isRegisteringRef.current = true;
    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      await openSession(credential.user);
    } finally {
      isRegisteringRef.current = false;
    }
  };

  const registerUser = async (data: RegisterUserData) => {
    if (!data.password) throw new Error('Choose a password.');
    isRegisteringRef.current = true;
    try {
      const { user } = await createUserWithEmailAndPassword(auth, data.email.trim(), data.password);
      await updateProfile(user, { displayName: data.name.trim() }).catch(() => {});
      await sendEmailVerification(user).catch((error) => console.warn('Confirmation email not sent:', error));
      const { password, ...details } = data;
      pendingRegistrationCache.set(user.uid, details);
      announceProfile(await openSession(user));
    } finally {
      isRegisteringRef.current = false;
    }
  };

  const sendVerificationEmail = async () => {
    if (auth.currentUser) await sendEmailVerification(auth.currentUser);
  };

  const loginWithGoogle = async (prefilledData?: Partial<RegisterUserData>) => {
    isRegisteringRef.current = true;
    try {
      const { user } = await signInWithPopup(auth, googleProvider);
      if (prefilledData) {
        const { password, ...details } = prefilledData;
        pendingRegistrationCache.set(user.uid, details);
      }
      announceProfile(await openSession(user));
    } finally {
      isRegisteringRef.current = false;
    }
  };

  const logout = async () => {
    // The next person on this computer must not find messages or connections.
    ['alumnisphere_connections_cache', 'alumnisphere_mentorship_cache'].forEach((key) => localStorage.removeItem(key));
    sessionStorage.removeItem('alumniSphereAdminToken');
    try {
      await signOut(auth);
    } catch (e) {}
    setCurrentUser(null);
    setUserProfile(null);
    setSimulatedRole(null);
  };

  const resetPasswordWithEmail = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const updateProfileData = async (data: Partial<UserProfile>) => {
    if (!currentUser || !userProfile) return;
    const now = new Date().toISOString();
    const userDocRef = doc(db, 'users', currentUser.uid);

    const safeUpdates: Partial<UserProfile> = { ...data, updatedAt: now };
    delete safeUpdates.id;
    delete safeUpdates.uid;
    delete safeUpdates.email;
    delete safeUpdates.status;
    delete safeUpdates.isVerifiedAlumni;
    delete safeUpdates.assignedUniversity;
    delete safeUpdates.assignedDepartment;
    delete safeUpdates.createdAt;
    delete safeUpdates.role;
    if (safeUpdates.linkedin !== undefined) safeUpdates.linkedin = webLink(safeUpdates.linkedin);
    if (safeUpdates.portfolioUrl !== undefined) safeUpdates.portfolioUrl = webLink(safeUpdates.portfolioUrl);

    // Support profileType and role transitions between Student and Alumni
    delete safeUpdates.profileType;
    if (userProfile.role === 'STUDENT' || userProfile.role === 'ALUMNI') {
      if (data.profileType === 'Alumni') {
        safeUpdates.profileType = 'Alumni';
        safeUpdates.role = 'ALUMNI';
      } else if (data.profileType === 'Student') {
        safeUpdates.profileType = 'Student';
        safeUpdates.role = 'STUDENT';
      }
    }

    const factChanged = VERIFIED_FACTS.some(
      (key) => safeUpdates[key] !== undefined && safeUpdates[key] !== (userProfile[key] || '')
    );
    // An administrator may have given the badge while this page was open, so ask for the current value.
    const latest = await getDoc(userDocRef);
    const isVerified = latest.exists() && latest.data().isVerifiedAlumni === true;
    if (isVerified && factChanged) safeUpdates.isVerifiedAlumni = false;

    const updated: UserProfile = {
      ...userProfile,
      isVerifiedAlumni: isVerified,
      ...safeUpdates,
      updatedAt: now,
    };

    await updateDoc(userDocRef, safeUpdates);
    // The account is saved at this point; the public row follows from it.
    if (Object.keys(safeUpdates).some((key) => key !== 'followedUniversities' && key !== 'savedUniversities' && key !== 'updatedAt')) {
      await syncDirectory(updated);
    }

    // Update author info on the member's posts
    try {
      const postsSnap = await getDocs(query(collection(db, 'posts'), where('userId', '==', currentUser.uid)));
      for (const p of postsSnap.docs) {
        await updateDoc(doc(db, 'posts', p.id), {
          authorName: updated.name,
          authorPhotoUrl: updated.photoUrl || '',
          authorUniversity: updated.university || '',
          authorDepartment: updated.department || '',
          updatedAt: now,
        }).catch(() => {});
      }
    } catch (e) {}

    announceProfile(updated, userProfile.university !== updated.university ? userProfile.university : undefined);
    setUserProfile(updated);
  };

  // Public website role: public members operate as regular students or alumni
  const effectiveRole: Role = userProfile?.role || 'STUDENT';

  // Role calculations
  const isSuperAdmin = isTrustedSuperAdmin(currentUser);
  const isUniversityAdmin = isSuperAdmin || userProfile?.role === 'UNIVERSITY_ADMIN';
  const isDepartmentAdmin = isSuperAdmin || userProfile?.role === 'DEPARTMENT_ADMIN';

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile,
        loading,
        effectiveRole,
        isSuperAdmin,
        isUniversityAdmin,
        isDepartmentAdmin,
        simulatedRole,
        setSimulatedRole,
        loginWithEmail,
        registerUser,
        loginWithGoogle,
        logout,
        resetPasswordWithEmail,
        updateProfileData,
        refreshProfile,
        sendVerificationEmail,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
