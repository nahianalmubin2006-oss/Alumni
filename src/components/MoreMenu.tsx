import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ArrowRight, Handshake, Heart, LogOut, MapPin, MessageCircle, ScrollText, ShieldCheck, Smartphone, Users } from 'lucide-react';
import { useAdminPerson } from '../admin/useAdminPerson';
import { useAuth } from '../context/AuthContext';
import { profileProgress } from '../member/questions';
import { motionAllowed } from '../motion/motion';
import { install, useInstall } from '../utils/install';
import { Face } from './Face';

interface MoreMenuProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  waiting: number;
  unread: number;
}

/** The menu in the corner. Every entry has a small movement of its own, and the night really falls. */
export const MoreMenu: React.FC<MoreMenuProps> = ({ onNavigate, darkMode, onToggleDarkMode, waiting, unread }) => {
  const { currentUser, userProfile, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const canInstall = useInstall();
  const admin = useAdminPerson(open);
  const [explain, setExplain] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      opener.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const go = (page: string, params?: Record<string, string>) => {
    setOpen(false);
    onNavigate(page, params);
  };

  /** The new light spreads over the page from the switch. */
  const switchLight = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (!document.startViewTransition || !motionAllowed()) return onToggleDarkMode();
    const sky = event.currentTarget.querySelector('.sky-switch')!.getBoundingClientRect();
    const page = document.documentElement;
    page.style.setProperty('--light-from', `${sky.left + sky.width / 2}px ${sky.top + sky.height / 2}px`);
    page.classList.add('light-spreads');
    const change = document.startViewTransition(() => flushSync(onToggleDarkMode));
    change.ready.catch(() => undefined);
    change.finished.catch(() => undefined).finally(() => page.classList.remove('light-spreads'));
  };

  const rows: Array<{ id: string; label: string; icon: React.ReactNode; go: () => void; count?: number }> = [
    ...(admin ? [{ id: 'admin', label: 'Admin panel', icon: <ShieldCheck />, go: () => go('admin') }] : []),
    { id: 'batch', label: 'Your batch', icon: <Users />, go: () => go('my-batch') },
    ...(currentUser ? [{ id: 'messages', label: 'Messages', icon: <MessageCircle />, go: () => go('messages'), count: unread }] : []),
    { id: 'network', label: 'Network and mentors', icon: <Handshake />, go: () => go('network'), count: waiting },
    { id: 'nearby', label: 'Who is nearby', icon: <MapPin />, go: () => go('nearby') },
    ...(canInstall ? [{ id: 'install', label: 'Keep it on your phone', icon: <Smartphone />, go: () => { if (canInstall === 'ask') { setOpen(false); void install(); } else setExplain(true); } }] : []),
    { id: 'creator', label: 'Who made this', icon: <Heart />, go: () => go('creator') },
    { id: 'terms', label: 'Terms and privacy', icon: <ScrollText />, go: () => go('terms') },
  ];
  const progress = userProfile ? profileProgress(userProfile) : null;

  return (
    <div ref={box} className="relative">
      <button ref={opener} type="button" onClick={() => setOpen(!open)} aria-label={open ? 'Close the menu' : 'More options'} aria-expanded={open} className={`more-opener ${open ? 'is-open' : ''}`}>
        <span /><span /><span />
      </button>
      {open && (
        <div className="more-menu">
          {currentUser && userProfile ? (
            <button type="button" onClick={() => go('account')} className="more-me">
              <Face name={userProfile.name} photo={userProfile.photoUrl} className="w-12 h-12 text-base" />
              <span className="min-w-0 flex-1">
                <span className="display block text-lg font-bold leading-tight truncate">{userProfile.name}</span>
                <span className="block text-sm opacity-85">{progress!.percent === 100 ? 'Your profile is complete' : `Your profile is ${progress!.percent}% done`}</span>
                <span className="more-bar" aria-hidden="true"><i style={{ width: `${progress!.percent}%` }} /></span>
              </span>
              <ArrowRight className="more-arrow w-5 h-5" />
            </button>
          ) : (
            <button type="button" onClick={() => go('account', currentUser ? undefined : { mode: 'signup' })} className="more-me is-guest">
              <span className="min-w-0 flex-1"><span className="display block text-lg font-bold leading-tight">{currentUser ? 'Your profile' : 'Join your batch'}</span><span className="block text-sm">{currentUser ? 'Open it' : 'Or log in, if you have been here before'}</span></span>
              <ArrowRight className="more-arrow w-5 h-5" />
            </button>
          )}

          <button type="button" role="switch" aria-checked={darkMode} aria-label="Dark mode" onClick={switchLight} className="more-row more-light" style={{ ['--i' as string]: 1 }}>
            <span className="flex-1">{darkMode ? 'Good night' : 'Good day'}</span>
            <span className={`sky-switch ${darkMode ? 'is-night' : ''}`} aria-hidden="true"><i className="sky-stars" /><i className="sky-cloud" /><i className="sky-ball" /></span>
          </button>

          {rows.map((row, index) => (
            <button key={row.id} type="button" onClick={row.go} className={`more-row more-${row.id}`} style={{ ['--i' as string]: index + 2 }}>
              <span className="more-icon">{row.icon}</span>
              <span className="flex-1">{row.label}</span>
              {row.count ? <b className="more-count">{row.count}</b> : <ArrowRight className="more-arrow w-4 h-4" />}
            </button>
          ))}
          {explain && <p role="status" className="more-explain">Press the share button of Safari, then choose <b>Add to Home Screen</b>.</p>}
          {currentUser && (
            <button type="button" onClick={() => { void logout(); go('home'); }} className="more-row more-leave" style={{ ['--i' as string]: rows.length + 2 }}>
              <span className="more-icon"><LogOut /></span>
              <span className="flex-1">Log out</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
