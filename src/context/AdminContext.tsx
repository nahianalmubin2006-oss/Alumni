import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AdminSessionUser } from '../types';
import { auth, googleProvider } from '../firebase';
import { signInWithEmailAndPassword, signInWithPopup, sendPasswordResetEmail, onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { isSuperAdminEmail } from './AuthContext';
import { HAS_SERVER } from '../hosting';

interface AdminContextType {
  adminToken: string | null;
  adminUser: AdminSessionUser | null;
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  loading: boolean;
  authChecked: boolean;
  authError: string | null;
  loginAdmin: (email: string, password: string, expectedRole?: 'SUPER_ADMIN' | 'CO_ADMIN' | 'UNIVERSITY_ADMIN' | 'DEPARTMENT_ADMIN') => Promise<AdminSessionUser>;
  loginAdminWithGoogle: () => Promise<AdminSessionUser>;
  logoutAdmin: () => Promise<void>;
  checkAdminAuth: () => Promise<boolean>;
  sendAdminPasswordReset: (email: string) => Promise<void>;
  apiFetch: (endpoint: string, options?: RequestInit) => Promise<Response>;
}

const AdminContext = createContext<AdminContextType | undefined>(undefined);

const TOKEN_STORAGE_KEY = 'alumniSphereAdminToken';

/**
 * Without a server the owner's own Firebase sign-in is the admin session. This only decides which
 * screen to show: the Firestore rules check the same confirmed address on every read and write.
 */
function ownerFrom(user: User | null): AdminSessionUser | null {
  if (!user?.emailVerified || !isSuperAdminEmail(user.email)) return null;
  return { id: user.uid, email: user.email || '', name: user.displayName || 'Site owner', role: 'SUPER_ADMIN', status: 'APPROVED' };
}

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [adminToken, setAdminToken] = useState<string | null>(() => {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  });
  const [adminUser, setAdminUser] = useState<AdminSessionUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Authenticated fetch wrapper
  const apiFetch = useCallback(
    async (endpoint: string, options: RequestInit = {}): Promise<Response> => {
      const headers = new Headers(options.headers || {});
      const token = adminToken || sessionStorage.getItem(TOKEN_STORAGE_KEY);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
      }

      const response = await fetch(endpoint, {
        ...options,
        headers,
      });

      // If token expired or invalid, auto logout on 401
      if (response.status === 401 && endpoint !== '/api/admin/auth/login') {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        setAdminToken(null);
        setAdminUser(null);
      }

      return response;
    },
    [adminToken]
  );

  // Server-side auth check
  const checkAdminAuth = useCallback(async (): Promise<boolean> => {
    if (!HAS_SERVER) {
      await auth.authStateReady();
      const owner = ownerFrom(auth.currentUser);
      setAdminUser(owner);
      setLoading(false);
      setAuthChecked(true);
      return Boolean(owner);
    }
    let token = sessionStorage.getItem(TOKEN_STORAGE_KEY);

    // If no session token, check if Firebase Auth has an active super admin user
    if (!token && auth.currentUser?.emailVerified && auth.currentUser.email && isSuperAdminEmail(auth.currentUser.email)) {
      try {
        const exchangeRes = await fetch('/api/admin/auth/firebase-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idToken: await auth.currentUser.getIdToken(),
          }),
        });
        if (exchangeRes.ok) {
          const exchangeData = await exchangeRes.json();
          if (exchangeData.token && exchangeData.user) {
            sessionStorage.setItem(TOKEN_STORAGE_KEY, exchangeData.token);
            token = exchangeData.token;
            setAdminToken(exchangeData.token);
            setAdminUser(exchangeData.user);
            setAuthError(null);
            setLoading(false);
            setAuthChecked(true);
            return true;
          }
        }
      } catch (e) {}
    }

    if (!token) {
      setAdminToken(null);
      setAdminUser(null);
      setLoading(false);
      setAuthChecked(true);
      return false;
    }

    try {
      setLoading(true);
      const res = await fetch('/api/admin/auth/me', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (res.ok) {
        const data = await res.json();
        if (data.authenticated && data.user) {
          setAdminToken(token);
          setAdminUser(data.user);
          setAuthError(null);
          setLoading(false);
          setAuthChecked(true);
          return true;
        }
      }

      // If server denied or token expired, invalidate client session
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      setAdminToken(null);
      setAdminUser(null);
      setLoading(false);
      setAuthChecked(true);
      return false;
    } catch (err) {
      console.error('Failed to verify admin authentication status:', err);
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      setAdminToken(null);
      setAdminUser(null);
      setLoading(false);
      setAuthChecked(true);
      return false;
    }
  }, []);

  // Check auth on initial mount & synchronize on Firebase auth changes
  useEffect(() => {
    checkAdminAuth();

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!HAS_SERVER) {
        setAdminUser(ownerFrom(fbUser));
        return;
      }
      if (fbUser?.emailVerified && fbUser.email && isSuperAdminEmail(fbUser.email)) {
        const currentToken = sessionStorage.getItem(TOKEN_STORAGE_KEY);
        if (!currentToken) {
          try {
            const exchangeRes = await fetch('/api/admin/auth/firebase-login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                idToken: await fbUser.getIdToken(),
              }),
            });
            if (exchangeRes.ok) {
              const exchangeData = await exchangeRes.json();
              if (exchangeData.token && exchangeData.user) {
                sessionStorage.setItem(TOKEN_STORAGE_KEY, exchangeData.token);
                setAdminToken(exchangeData.token);
                setAdminUser(exchangeData.user);
                setAuthError(null);
              }
            }
          } catch (e) {}
        }
      }
    });

    return () => unsub();
  }, [checkAdminAuth]);

  /** Trades a Firebase sign-in for an admin session. The server decides whether this person has a role. */
  const exchangeFirebaseUser = async (user: User): Promise<AdminSessionUser> => {
    if (!HAS_SERVER) {
      const owner = ownerFrom(user);
      if (!owner) {
        throw new Error(
          isSuperAdminEmail(user.email)
            ? 'Confirm this email address first, or use “Continue with Google”.'
            : 'This account has no administrator access.'
        );
      }
      setAdminUser(owner);
      setAuthError(null);
      setAuthChecked(true);
      return owner;
    }
    const response = await fetch('/api/admin/auth/firebase-login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // A fresh token carries the current "email confirmed" state.
      body: JSON.stringify({ idToken: await user.getIdToken(true) }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.token || !data.user) {
      throw new Error(data.error || 'This account has no active administrator assignment.');
    }
    sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
    setAdminToken(data.token);
    setAdminUser(data.user);
    setAuthError(null);
    setAuthChecked(true);
    return data.user;
  };

  const loginAdminWithGoogle = async (): Promise<AdminSessionUser> => {
    const { user } = await signInWithPopup(auth, googleProvider);
    return exchangeFirebaseUser(user);
  };

  // Login handler
  const loginAdmin = async (email: string, password: string, expectedRole?: 'SUPER_ADMIN' | 'CO_ADMIN' | 'UNIVERSITY_ADMIN' | 'DEPARTMENT_ADMIN'): Promise<AdminSessionUser> => {
    setLoading(true);
    setAuthError(null);

    const trimmedEmail = email.trim().toLowerCase();

    // Central administrators use the server credential store. Institution admins must
    // authenticate through Firebase first; sending them to the central password endpoint
    // would incorrectly count their valid login as a failed central-admin attempt.
    if (HAS_SERVER && expectedRole !== 'UNIVERSITY_ADMIN' && expectedRole !== 'DEPARTMENT_ADMIN' && expectedRole !== 'SUPER_ADMIN') {
      try {
        const res = await fetch('/api/admin/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: trimmedEmail, password }),
        });

        const data = await res.json();

        if (res.ok && data.token && data.user) {
          sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
          setAdminToken(data.token);
          setAdminUser(data.user);
          setAuthError(null);
          setAuthChecked(true);
          setLoading(false);
          return data.user;
        }
      } catch (serverErr) {
        console.warn('Server admin login unavailable; attempting Firebase auth verification.');
      }
    }

    // Firebase proves identity; the server exchange verifies active role and institution scope.
    let exchangeError = '';
    try {
      const fbUserCred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      const signedIn = await exchangeFirebaseUser(fbUserCred.user);
      setLoading(false);
      return signedIn;
    } catch (fbErr: any) {
      console.warn('Firebase auth attempt error:', fbErr?.code || fbErr?.message);
      if (fbErr?.code && String(fbErr.code).startsWith('auth/')) {
        exchangeError = 'Invalid administrative credentials. Please verify your email and password.';
      } else if (fbErr?.message) {
        exchangeError = fbErr.message;
      }
    }

    // Super Admins should establish a Firebase session when possible so Firestore-backed
    // Super Admin features (such as profile-claim review) are authorized as well. Keep the
    // legacy server credential path as a fallback for existing deployments.
    if (HAS_SERVER && expectedRole === 'SUPER_ADMIN') {
      try {
        const res = await fetch('/api/admin/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: trimmedEmail, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.token && data.user) {
          sessionStorage.setItem(TOKEN_STORAGE_KEY, data.token);
          setAdminToken(data.token);
          setAdminUser(data.user);
          setAuthError(null);
          setAuthChecked(true);
          setLoading(false);
          return data.user;
        }
      } catch (serverErr) {
        console.warn('Fallback server admin login failed.');
      }
    }

    setLoading(false);
    const msg = exchangeError || 'Invalid administrative credentials. Please verify your email and password.';
    setAuthError(msg);
    throw new Error(msg);
  };

  const sendAdminPasswordReset = async (email: string): Promise<void> => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  // Logout handler
  const logoutAdmin = async (): Promise<void> => {
    const token = adminToken || sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      try {
        await fetch('/api/admin/auth/logout', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
      } catch (e) {
        console.warn('Admin logout endpoint call warning:', e);
      }
    }

    // Without this, an owner's Google sign-in would open the admin panel again on the next visit.
    await signOut(auth).catch(() => {});

    // Completely wipe administrative session state
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    setAdminToken(null);
    setAdminUser(null);
    setAuthError(null);
    setAuthChecked(true);
  };

  const isAuthenticated = !!adminUser && ['ADMIN', 'SUPER_ADMIN', 'CO_ADMIN', 'UNIVERSITY_ADMIN', 'DEPARTMENT_ADMIN'].includes(adminUser.role);
  const isSuperAdmin = isAuthenticated && adminUser?.role === 'SUPER_ADMIN';
  const isAdmin = isAuthenticated;

  return (
    <AdminContext.Provider
      value={{
        adminToken,
        adminUser,
        isAuthenticated,
        isSuperAdmin,
        isAdmin,
        loading,
        authChecked,
        authError,
        loginAdmin,
        loginAdminWithGoogle,
        logoutAdmin,
        checkAdminAuth,
        sendAdminPasswordReset,
        apiFetch,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
};

export const useAdmin = () => {
  const context = useContext(AdminContext);
  if (!context) {
    throw new Error('useAdmin must be used within an AdminProvider');
  }
  return context;
};
