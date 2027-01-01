import React from 'react';
import { ArrowRight, House } from 'lucide-react';

export const NotFoundView: React.FC<{ onNavigate: (page: string) => void }> = ({ onNavigate }) => (
  <div className="max-w-2xl mx-auto px-5 py-20 sm:py-28 text-center">
    <p className="lost-number display" aria-hidden="true"><span>4</span><span>0</span><span>4</span></p>
    <h1 className="page-title mt-4">This page has graduated</h1>
    <p className="mt-4 text-lg text-slate-600">It moved on, or the address has a typing mistake. Everyone else is still here.</p>
    <div className="mt-8 flex flex-wrap justify-center gap-3">
      <button type="button" onClick={() => onNavigate('home')} className="btn btn-primary"><House className="w-4 h-4" /> Go to the home page</button>
      <button type="button" onClick={() => onNavigate('universities')} className="btn btn-secondary">Find a university <ArrowRight className="w-4 h-4" /></button>
    </div>
  </div>
);
