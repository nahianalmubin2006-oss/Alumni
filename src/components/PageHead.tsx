import React from 'react';
import { ArrowLeft } from 'lucide-react';

interface PageHeadProps {
  title: React.ReactNode;
  text?: React.ReactNode;
  back?: { label: string; onClick: () => void };
  children?: React.ReactNode;
}

/** The top of an ordinary page: the way back, its name, and what can be done here. Blue on phones. */
export const PageHead: React.FC<PageHeadProps> = ({ title, text, back, children }) => (
  <header className="phone-band page-head">
    {back && (
      <button type="button" onClick={back.onClick} className="back-link">
        <ArrowLeft className="w-4 h-4" /> {back.label}
      </button>
    )}
    <h1 className={`page-title ${back ? 'mt-4 sm:mt-6' : ''}`}>{title}</h1>
    {text && <p className="mt-3 text-lg text-slate-600 max-w-2xl">{text}</p>}
    {children && <div className="mt-5 flex flex-wrap gap-2.5">{children}</div>}
  </header>
);
