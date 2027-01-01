import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider, useData } from './context/DataContext';
import { AdminProvider, useAdmin } from './context/AdminContext';
import { setReturning } from './utils/returning';
import { changePage, useArrivals } from './motion/motion';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';

// Public User Views
import { HomeView } from './views/HomeView';
import { UniversitiesView } from './views/UniversitiesView';
import { UniversityDetailView } from './views/UniversityDetailView';
import { NotableAlumniView } from './views/NotableAlumniView';
import { DepartmentsView } from './views/DepartmentsView';
import { DepartmentUniversitiesView } from './views/DepartmentUniversitiesView';
import { DepartmentProfileView } from './views/DepartmentProfileView';
import { DepartmentBatchView } from './views/DepartmentBatchView';
import { AlumniView } from './views/AlumniView';
import { AlumniAnalyticsView } from './views/AlumniAnalyticsView';
import { AlumniProfileView } from './views/AlumniProfileView';
import { LiveNewsView } from './views/LiveNewsView';
import { NewsDetailView } from './views/NewsDetailView';
import { SearchPageView } from './views/SearchPageView';
import { AccountView } from './views/AccountView';
import { NetworkView } from './views/NetworkView';
import { TermsView } from './views/TermsView';
import { CreatorView } from './views/CreatorView';

// Dedicated Isolated Admin Views
import { AdminLoginView } from './views/admin/AdminLoginView';
import { AdminDashboardView } from './views/admin/AdminDashboardView';
import { InstitutionAdminDashboardView } from './views/admin/InstitutionAdminDashboardView';

// Every public page has its own URL so it can be refreshed, bookmarked and shared.
const PAGE_PATHS: Record<string, string> = {
  home: '/',
  'admin-login': '/admin/login',
  'admin-dashboard': '/admin/dashboard',
  universities: '/universities',
  universityDetail: '/universities/view',
  department: '/department',
  departmentUniversities: '/department/universities',
  departmentProfile: '/department/view',
  departmentBatch: '/department/batch',
  alumni: '/alumni',
  notableAlumni: '/alumni/notable',
  alumniProfile: '/alumni/view',
  analytics: '/analytics',
  network: '/network',
  news: '/news',
  newsDetail: '/news/view',
  account: '/account',
  terms: '/terms',
  creator: '/creator',
  search: '/search',
};

function getUrlForPage(page: string, params: Record<string, string> = {}): string {
  const path = PAGE_PATHS[page === 'admin' ? 'admin-login' : page] || '/';
  const query = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== '')
  ).toString();
  return query ? `${path}?${query}` : path;
}

function getInitialPageFromPath(): { page: string; params: Record<string, string> } {
  if (typeof window === 'undefined') return { page: 'home', params: {} };
  const pathname = window.location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const params: Record<string, string> = {};
  new URLSearchParams(window.location.search).forEach((value, key) => {
    params[key] = value;
  });

  if (pathname.startsWith('/admin/dashboard')) return { page: 'admin-dashboard', params: {} };
  if (pathname === '/admin') return { page: 'admin-login', params: {} };
  if (pathname === '/search') return { page: 'search', params: { query: params.query || params.q || '' } };

  const match = Object.entries(PAGE_PATHS).find(([, path]) => path === pathname);
  return match ? { page: match[0], params } : { page: 'home', params: {} };
}

/** Sits beside the page, inside the parts that wait for data, and starts over with every page. */
const PageArrivals: React.FC<{ page: string }> = ({ page }) => {
  useArrivals(page);
  return null;
};

/** While maintenance mode is on, only the site owner sees the site. The account page stays open for signing in. */
const MaintenanceGate: React.FC<{ allow: boolean; children: React.ReactNode }> = ({ allow, children }) => {
  const { platformSettings } = useData();
  const { isSuperAdmin } = useAuth();
  if (!platformSettings.maintenanceMode || isSuperAdmin || allow) return <>{children}</>;
  return (
    <main className="min-h-screen flex items-center justify-center px-6 text-center">
      <div>
        <h1 className="page-title">We will be back soon</h1>
        <p className="mt-3 text-lg text-slate-600">AlumniSphere is being updated. Please try again a little later.</p>
      </div>
    </main>
  );
};

const AdminDashboardRouter: React.FC<{
  onNavigatePublic: () => void;
  onLogoutSuccess: () => void;
  onBack?: () => void;
}> = (props) => {
  const { adminUser } = useAdmin();
  if (adminUser?.role === 'UNIVERSITY_ADMIN' || adminUser?.role === 'DEPARTMENT_ADMIN') {
    return <InstitutionAdminDashboardView onNavigatePublic={props.onNavigatePublic} onLogoutSuccess={props.onLogoutSuccess} />;
  }
  return <AdminDashboardView {...props} />;
};

export default function App() {
  const initial = getInitialPageFromPath();
  const [currentPage, setCurrentPage] = useState<string>(initial.page);
  const [pageParams, setPageParams] = useState<Record<string, string>>(initial.params);
  const [navHistory, setNavHistory] = useState<Array<{ page: string; params: Record<string, string> }>>([]);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('alumniSphereDarkMode') === '1';
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark-mode');
    } else {
      document.documentElement.classList.remove('dark-mode');
    }
    localStorage.setItem('alumniSphereDarkMode', darkMode ? '1' : '0');
  }, [darkMode]);

  const handleToggleDarkMode = () => {
    setDarkMode((prev) => !prev);
  };

  const getUpperPage = (
    page: string,
    params: Record<string, string>
  ): { page: string; params: Record<string, string> } => {
    switch (page) {
      case 'universityDetail':
        return { page: 'universities', params: {} };
      case 'departmentUniversities':
        return { page: 'department', params: {} };
      case 'departmentProfile':
        if (params.dept) {
          return { page: 'departmentUniversities', params: { dept: params.dept, group: params.group || 'Academic' } };
        }
        return { page: 'department', params: {} };
      case 'departmentBatch':
        if (params.dept && params.uni) {
          return { page: 'departmentProfile', params: { dept: params.dept, uni: params.uni } };
        }
        return { page: 'department', params: {} };
      case 'alumniProfile':
      case 'notableAlumni':
      case 'analytics':
        return { page: 'alumni', params: {} };
      case 'newsDetail':
        return { page: 'news', params: {} };
      case 'universities':
      case 'department':
      case 'alumni':
      case 'news':
      case 'search':
      case 'account':
      case 'terms':
      case 'creator':
      case 'admin-login':
      case 'admin-dashboard':
        return { page: 'home', params: {} };
      default:
        return { page: 'home', params: {} };
    }
  };

  const handleNavigate = (page: string, params: Record<string, string> = {}) => {
    setReturning(false);
    let targetPage = page;
    const targetParams = { ...params };
    if (page.includes('?')) {
      const [p, qs] = page.split('?');
      targetPage = p;
      const parsed = new URLSearchParams(qs);
      parsed.forEach((v, k) => {
        targetParams[k] = v;
      });
    }

    if (targetPage !== currentPage || JSON.stringify(targetParams) !== JSON.stringify(pageParams)) {
      setNavHistory((prev) => [...prev, { page: currentPage, params: pageParams }]);
    }
    changePage(() => {
      setCurrentPage(targetPage);
      setPageParams(targetParams);
      window.scrollTo({ top: 0, behavior: 'instant' });
    }, targetPage === 'universityDetail');

    // Synchronize browser URL bar and history
    const newPath = getUrlForPage(targetPage, targetParams);

    if (window.location.pathname + window.location.search !== newPath || window.history.state?.page !== targetPage) {
      window.history.pushState({ page: targetPage, params: targetParams }, '', newPath);
    }

  };

  const handleBack = () => {
    setReturning(true);
    // If navigation history stack has a previous page, return to it
    if (navHistory.length > 0) {
      const prev = navHistory[navHistory.length - 1];
      setNavHistory((old) => old.slice(0, old.length - 1));
      changePage(() => {
        setCurrentPage(prev.page);
        setPageParams(prev.params);
        window.scrollTo({ top: 0, behavior: 'instant' });
      }, false);

      const newPath = getUrlForPage(prev.page, prev.params);

      if (window.location.pathname + window.location.search !== newPath || window.history.state?.page !== prev.page) {
        window.history.pushState({ page: prev.page, params: prev.params }, '', newPath);
      }
      return;
    }

    // Otherwise, move to the hierarchical upper page
    const upper = getUpperPage(currentPage, pageParams);
    changePage(() => {
      setCurrentPage(upper.page);
      setPageParams(upper.params);
      window.scrollTo({ top: 0, behavior: 'instant' });
    }, false);

    const newPath = getUrlForPage(upper.page, upper.params);

    if (window.location.pathname + window.location.search !== newPath || window.history.state?.page !== upper.page) {
      window.history.pushState({ page: upper.page, params: upper.params }, '', newPath);
    }
  };

  // Browser back / forward button synchronization
  useEffect(() => {
    // Seed initial history state
    if (!window.history.state?.page) {
      window.history.replaceState({ page: initial.page, params: initial.params }, '', window.location.pathname + window.location.search);
    }

    const handlePopState = (event: PopStateEvent) => {
      setReturning(true);
      if (event.state && event.state.page) {
        setCurrentPage(event.state.page);
        setPageParams(event.state.params || {});
        return;
      }
      const state = getInitialPageFromPath();
      setCurrentPage(state.page);
      setPageParams(state.params);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleSearch = (query: string) => {
    setCurrentPage('search');
    setPageParams({ query });
    window.history.pushState({ page: 'search', params: { query } }, '', getUrlForPage('search', { query }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ==========================================
  // ISOLATED ADMIN PORTAL ROUTING
  // ==========================================

  // Admin Login route: /admin/login or /admin
  if (currentPage === 'admin-login' || currentPage === 'admin') {
    return (
      <AuthProvider>
        <DataProvider>
          <AdminProvider>
            <AdminLoginView
              onNavigatePublic={() => handleNavigate('home')}
              onLoginSuccess={() => handleNavigate('admin-dashboard')}
              onBack={handleBack}
            />
          </AdminProvider>
        </DataProvider>
      </AuthProvider>
    );
  }

  // Admin Dashboard route: /admin/dashboard
  // Access is strictly verified by server-side Admin Auth Check
  if (currentPage === 'admin-dashboard') {
    return (
      <AuthProvider>
        <DataProvider>
          <AdminProvider>
            <AdminDashboardRouter
              onNavigatePublic={() => handleNavigate('home')}
              onLogoutSuccess={() => handleNavigate('admin-login')}
              onBack={handleBack}
            />
          </AdminProvider>
        </DataProvider>
      </AuthProvider>
    );
  }

  // ==========================================
  // USER WEBSITE ROUTING (NORMAL USER EXPERIENCE)
  // ==========================================
  return (
    <AuthProvider>
      <DataProvider>
        <MaintenanceGate allow={currentPage === 'account'}>
        <div className="min-h-screen flex flex-col justify-between">
          <div>
            <Navbar
              currentPage={currentPage}
              onNavigate={handleNavigate}
              onBack={handleBack}
              darkMode={darkMode}
              onToggleDarkMode={handleToggleDarkMode}
            />

            <PageArrivals page={`${currentPage}?${JSON.stringify(pageParams)}`} />
            <main>
              {currentPage === 'home' && (
                <HomeView onNavigate={handleNavigate} onSearch={handleSearch} />
              )}

              {currentPage === 'universities' && (
                <UniversitiesView onNavigate={handleNavigate} onBack={handleBack} />
              )}

              {currentPage === 'universityDetail' && (
                <UniversityDetailView
                  universityName={pageParams.name || 'University of Dhaka'}
                  onNavigate={handleNavigate}
                  onBack={handleBack}
                />
              )}

              {currentPage === 'notableAlumni' && <NotableAlumniView onNavigate={handleNavigate} onBack={handleBack} />}

              {currentPage === 'department' && (
                <DepartmentsView onNavigate={handleNavigate} onBack={handleBack} />
              )}

              {currentPage === 'departmentUniversities' && (
                <DepartmentUniversitiesView
                  departmentName={pageParams.dept || 'Computer Science & Engineering'}
                  departmentGroup={pageParams.group || 'Engineering'}
                  onNavigate={handleNavigate}
                  onBack={handleBack}
                />
              )}

              {currentPage === 'departmentProfile' && (
                <DepartmentProfileView
                  departmentName={pageParams.dept || 'Computer Science & Engineering'}
                  universityName={pageParams.uni || 'University of Dhaka'}
                  onNavigate={handleNavigate}
                  onBack={handleBack}
                />
              )}

              {currentPage === 'departmentBatch' && (
                <DepartmentBatchView
                  departmentName={pageParams.dept || 'Computer Science & Engineering'}
                  universityName={pageParams.uni || 'University of Dhaka'}
                  batchYear={pageParams.batch || '2023'}
                  batchNumber={pageParams.batchNumber ? Number(pageParams.batchNumber) : undefined}
                  onNavigate={handleNavigate}
                  onBack={handleBack}
                />
              )}

              {currentPage === 'alumni' && <AlumniView onNavigate={handleNavigate} onBack={handleBack} />}

              {currentPage === 'analytics' && (
                <AlumniAnalyticsView onNavigate={handleNavigate} onBack={handleBack} />
              )}

              {currentPage === 'alumniProfile' && (
                <AlumniProfileView
                  alumniId={pageParams.id}
                  alumniName={pageParams.name}
                  onNavigate={handleNavigate}
                  onBack={handleBack}
                />
              )}

              {currentPage === 'news' && <LiveNewsView onNavigate={handleNavigate} onBack={handleBack} />}

              {currentPage === 'newsDetail' && (
                <NewsDetailView
                  articleId={pageParams.id || 'news-1'}
                  onNavigate={handleNavigate}
                  onBack={handleBack}
                />
              )}

              {currentPage === 'search' && (
                <SearchPageView
                  initialQuery={pageParams.query || ''}
                  onNavigate={handleNavigate}
                  onBack={handleBack}
                />
              )}

              {currentPage === 'account' && (
                <AccountView
                  onNavigate={handleNavigate}
                  onBack={handleBack}
                  pageParams={pageParams}
                />
              )}

              {currentPage === 'network' && (
                <NetworkView
                  onNavigate={handleNavigate}
                  onBack={handleBack}
                  pageParams={pageParams}
                />
              )}

              {currentPage === 'terms' && <TermsView onNavigate={handleNavigate} onBack={handleBack} />}

              {currentPage === 'creator' && <CreatorView onNavigate={handleNavigate} onBack={handleBack} />}
            </main>
          </div>

          <Footer onNavigate={handleNavigate} />
        </div>
        </MaintenanceGate>
      </DataProvider>
    </AuthProvider>
  );
}
