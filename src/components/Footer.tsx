import React from 'react';
import { LogoMark } from './Logo';
import { useAuth } from '../context/AuthContext';
import { ArrowUp } from 'lucide-react';

interface FooterProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
}

const LINKS: Array<[heading: string, links: Array<[page: string, label: string]>]> = [
  ['Explore', [['universities', 'Universities'], ['department', 'Departments'], ['alumni', 'Graduates'], ['notableAlumni', 'Well-known graduates']]],
  ['Take part', [['community', 'Community'], ['events', 'Events'], ['jobs', 'Jobs'], ['questions', 'Questions'], ['my-batch', 'Your batch'], ['network', 'Network and mentors'], ['news', 'Campus news'], ['analytics', 'Careers']]],
  ['AlumniSphere', [['why', 'Why join'], ['creator', 'About'], ['terms', 'Terms and privacy'], ['admin-login', 'Admin']]],
];

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const { currentUser } = useAuth();
  return (
  <footer className="site-footer">
    <div className="max-w-7xl mx-auto px-5 sm:px-6 pt-12 pb-8">
      <div className="grid grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr] gap-x-6 gap-y-10">
        <div className="col-span-2 lg:col-span-1">
          <LogoMark className="w-16 h-16 mb-5 logo-white" />
          <p className="display text-2xl sm:text-3xl font-bold leading-tight text-balance max-w-xs">{currentUser ? 'Know someone from your batch? Send them this page.' : 'Your batch is waiting for you.'}</p>
          <button type="button" onClick={() => onNavigate('account')} className="btn btn-join mt-5">{currentUser ? 'Open my profile' : 'Add my profile'}</button>
        </div>
        {LINKS.map(([heading, links]) => (
          <nav key={heading} aria-label={heading}>
            <h2 className="font-bold">{heading}</h2>
            <ul className="mt-3">
              {links.map(([page, label]) => (
                <li key={page}><button type="button" onClick={() => onNavigate(page, page === 'why' ? { lang: 'en' } : {})} className="footer-link">{label}</button></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mt-10 pt-6 border-t border-white/15 flex flex-wrap items-center justify-between gap-4 text-sm text-white/70">
        <p className="max-w-2xl">© {new Date().getFullYear()} AlumniSphere. University logos belong to their universities. Some descriptions are from Wikipedia (CC BY-SA).</p>
        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="footer-link inline-flex items-center gap-2">Back to top <ArrowUp className="w-4 h-4" /></button>
      </div>
    </div>
  </footer>
  );
};
