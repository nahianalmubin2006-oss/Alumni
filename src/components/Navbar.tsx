import React, { useState, useEffect, useRef } from 'react';
import { profileProgress } from '../member/questions';
import { Face } from './Face';
import { LogoMark } from './Logo';
import { MoreMenu } from './MoreMenu';
import { useAuth, SUPER_ADMIN_EMAIL } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { Role } from '../types';
import {
  Bell,
  Search,
  Home,
  Landmark,
  BookOpen,
  GraduationCap,
  Users,
  Newspaper,
} from 'lucide-react';

interface NavbarProps {
  currentPage: string;
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const PHONE_TABS = [
  { page: 'home', label: 'Home', icon: Home, also: [] as string[] },
  { page: 'universities', label: 'Universities', icon: Landmark, also: ['universityDetail'] },
  { page: 'department', label: 'Departments', icon: BookOpen, also: ['departmentUniversities', 'departmentProfile', 'departmentBatch'] },
  { page: 'alumni', label: 'Alumni', icon: GraduationCap, also: ['alumniProfile', 'notableAlumni', 'analytics'] },
  { page: 'community', label: 'Community', icon: Users, also: ['network', 'my-batch', 'events', 'jobs', 'questions', 'memories', 'nearby'] },
  { page: 'news', label: 'News', icon: Newspaper, also: ['newsDetail'] },
];

export const Navbar: React.FC<NavbarProps> = ({
  currentPage,
  onNavigate,
  onBack,
  darkMode,
  onToggleDarkMode,
}) => {
  const {
    currentUser,
    userProfile,
    effectiveRole,
    isSuperAdmin,
    simulatedRole,
    setSimulatedRole,
    logout,
  } = useAuth();
  const {
    notifications,
    markNotificationRead,
    clearNotifications,
    connectionRequests,
    mentorshipRequests,
  } = useData();

  const pendingIncomingCount = React.useMemo(() => {
    if (!currentUser) return 0;
    const uid = currentUser.uid.toLowerCase();
    const email = (userProfile?.email || currentUser.email || '').toLowerCase();
    const connCount = (connectionRequests || []).filter(
      (r) =>
        r.status === 'PENDING' &&
        (r.recipientId.toLowerCase() === uid || (r.recipientEmail && r.recipientEmail.toLowerCase() === email))
    ).length;
    const mentorCount = (mentorshipRequests || []).filter(
      (r) =>
        r.status === 'PENDING' &&
        (r.mentorId.toLowerCase() === uid || (r.mentorEmail && r.mentorEmail.toLowerCase() === email))
    ).length;
    return connCount + mentorCount;
  }, [currentUser, userProfile, connectionRequests, mentorshipRequests]);

  const [notifMenuOpen, setNotifMenuOpen] = useState(false);

  const notifMenuRef = useRef<HTMLDivElement>(null);
  // Close menus on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target as Node)) {
        setNotifMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadNotifs = notifications.filter(
    (n) =>
      !n.read &&
      (n.recipientId === currentUser?.uid || (isSuperAdmin && n.recipientId === 'ADMIN'))
  );

  return (
    <>
    <header className="sticky top-0 z-50 glass border-b border-soft">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between">
        {/* Brand & Contextual Back Navigation */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 text-left focus:outline-none cursor-pointer"
          >
            <LogoMark className="w-9 h-9 sm:w-10 sm:h-10" />
            {/* On a narrow phone a member's face and bell need the room; the gate is enough. */}
            <div className={`md:max-[860px]:sr-only ${currentUser ? 'max-[430px]:sr-only' : ''}`}>
              <div className="display font-extrabold navy tracking-tight text-lg leading-tight">
                AlumniSphere
              </div>
            </div>
          </button>

        </div>

        {/* Clean Main Navigation Tabs (original 5 tabs, no duplicate admin button) */}
        <nav className="hidden md:flex items-center gap-1">
          <button
            onClick={() => onNavigate('home')}
            className={`max-xl:hidden navbtn px-1.5 lg:px-2.5 xl:px-3 py-2 rounded-lg text-sm font-semibold transition ${
              currentPage === 'home' ? 'active' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Home
          </button>
          <button
            onClick={() => onNavigate('universities')}
            className={`navbtn px-1.5 lg:px-2.5 xl:px-3 py-2 rounded-lg text-sm font-semibold transition ${
              currentPage === 'universities' || currentPage === 'universityDetail' ? 'active' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Universities
          </button>
          <button
            onClick={() => onNavigate('department')}
            className={`navbtn px-1.5 lg:px-2.5 xl:px-3 py-2 rounded-lg text-sm font-semibold transition ${
              currentPage === 'department' || currentPage === 'departmentUniversities' || currentPage === 'departmentProfile' || currentPage === 'departmentBatch' ? 'active' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Departments
          </button>
          <button
            onClick={() => onNavigate('alumni')}
            className={`navbtn px-1.5 lg:px-2.5 xl:px-3 py-2 rounded-lg text-sm font-semibold transition ${
              currentPage === 'alumni' || currentPage === 'alumniProfile' ? 'active' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Alumni
          </button>
          <button
            onClick={() => onNavigate('community')}
            className={`navbtn px-1.5 lg:px-2.5 xl:px-3 py-2 rounded-lg text-sm font-semibold transition ${
              ['community', 'events', 'jobs', 'questions', 'memories', 'nearby', 'my-batch'].includes(currentPage) ? 'active' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Community
          </button>
          <button
            onClick={() => onNavigate('network')}
            className={`max-xl:hidden navbtn px-1.5 lg:px-2.5 xl:px-3 py-2 rounded-lg text-sm font-semibold transition inline-flex items-center gap-1.5 ${
              currentPage === 'network' ? 'active' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Network</span>
            {pendingIncomingCount > 0 && (
              <span className="w-4 h-4 bg-blue-600 text-white rounded-full text-[10px] font-bold inline-flex items-center justify-center shadow-xs">
                {pendingIncomingCount > 9 ? '9+' : pendingIncomingCount}
              </span>
            )}
          </button>
          <button
            onClick={() => onNavigate('news')}
            className={`navbtn px-1.5 lg:px-2.5 xl:px-3 py-2 rounded-lg text-sm font-semibold transition ${
              currentPage === 'news' || currentPage === 'newsDetail' ? 'active' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            News
          </button>
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {/* Search Trigger (Desktop + Mobile) */}
          <button
            onClick={() => onNavigate('search')}
            className="hidden sm:flex md:max-xl:hidden items-center gap-2 border border-soft bg-white px-3 py-2 rounded-xl text-sm text-slate-500 hover:border-slate-300 transition cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>Search</span>
          </button>
          <button
            onClick={() => onNavigate('search')}
            className="sm:max-md:hidden xl:hidden shrink-0 flex items-center justify-center w-10 h-10 rounded-xl border border-soft bg-white text-slate-600 hover:bg-slate-50 transition cursor-pointer"
            title="Search network"
            aria-label="Search"
          >
            <Search className="w-5 h-5" />
          </button>

          {/* Notifications button if logged in */}
          {currentUser && (
            <div className="relative" ref={notifMenuRef}>
              <button
                onClick={() => setNotifMenuOpen(!notifMenuOpen)}
                className="w-10 h-10 rounded-xl border border-soft bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 relative transition"
                title="Notifications"
              >
                <Bell className="w-5 h-5" />
                {unreadNotifs.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow">
                    {unreadNotifs.length > 9 ? '9+' : unreadNotifs.length}
                  </span>
                )}
              </button>

              {notifMenuOpen && (
                <div className="absolute right-0 top-12 w-[calc(100vw-1.5rem)] sm:w-96 max-w-[24rem] card p-3 z-50 max-h-[460px] flex flex-col shadow-2xl">
                  <div className="flex items-center justify-between pb-2 border-b border-soft px-1">
                    <span className="font-bold text-sm">Notifications</span>
                    {unreadNotifs.length > 0 && (
                      <button
                        onClick={clearNotifications}
                        className="text-xs text-blue-600 font-semibold hover:underline"
                      >
                        Mark all as read
                      </button>
                    )}
                  </div>
                  <div className="overflow-y-auto flex-1 divide-y divide-soft mt-1">
                    {notifications.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-400">
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.slice(0, 15).map((n) => (
                        <div
                          key={n.id}
                          className={`p-3 text-left transition ${
                            !n.read ? 'bg-blue-50/50' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <b className="text-xs text-slate-900 block">{n.title}</b>
                            {!n.read && (
                              <button
                                onClick={() => markNotificationRead(n.id)}
                                className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1"
                                title="Mark as read"
                              />
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-1 leading-relaxed">{n.message}</p>
                          <div className="flex items-center justify-between mt-2 text-[10px] text-slate-400">
                            <span>{new Date(n.createdAt).toLocaleDateString()}</span>
                            {n.actionUrl && (
                              <button
                                onClick={() => {
                                  markNotificationRead(n.id);
                                  setNotifMenuOpen(false);
                                  if (n.actionUrl) {
                                    onNavigate(n.actionUrl.replace('/', ''));
                                  }
                                }}
                                className="text-blue-600 font-semibold"
                              >
                                View →
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {currentUser && userProfile && (
            <button
              type="button"
              onClick={() => onNavigate('account')}
              aria-label={`Your profile, ${profileProgress(userProfile).percent}% done`}
              className="nav-me"
              style={{ ['--done' as string]: `${profileProgress(userProfile).percent}%` }}
            >
              <Face key={userProfile.photoUrl || 'none'} name={userProfile.name} photo={userProfile.photoUrl} className="w-9 h-9 text-sm" />
            </button>
          )}

          {/* Direct Log in / Sign up button if logged out */}
          {!currentUser && (
            <button
              onClick={() => onNavigate('account')}
              className="btn btn-join btn-compact"
            >
              <span className="whitespace-nowrap">Join<span className="hidden sm:inline"> or log in</span></span>
            </button>
          )}

          <MoreMenu onNavigate={onNavigate} darkMode={darkMode} onToggleDarkMode={onToggleDarkMode} waiting={pendingIncomingCount} />
        </div>
      </div>
    </header>
    <nav aria-label="Main" className="phone-tabs md:hidden">
      {PHONE_TABS.map(({ page, label, icon: Icon, also }) => {
        const active = currentPage === page || also.includes(currentPage);
        return (
          <button key={page} type="button" aria-current={active ? 'page' : undefined} onClick={() => onNavigate(page)}>
            <span className="phone-tab-icon">
              <Icon className="w-5 h-5" />
              {page === 'community' && pendingIncomingCount > 0 && <span className="phone-tab-count">{pendingIncomingCount > 9 ? '9+' : pendingIncomingCount}</span>}
            </span>
            {label}
          </button>
        );
      })}
    </nav>
    </>
  );
};
