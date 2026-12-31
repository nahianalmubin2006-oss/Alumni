import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { NotableList, useNotableAlumni } from '../components/NotableAlumni';

interface NotableAlumniViewProps {
  onNavigate: (page: string, params?: Record<string, string>) => void;
  onBack?: () => void;
}

export const NotableAlumniView: React.FC<NotableAlumniViewProps> = ({ onNavigate, onBack }) => {
  const { people, loading } = useNotableAlumni();
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="phone-band [--page-top:2rem]">
      <button type="button" onClick={() => (onBack ? onBack() : onNavigate('alumni'))} className="back-link">
        <ArrowLeft className="w-4 h-4" /> Graduates
      </button>
      <h1 className="page-title mt-6">Well-known graduates</h1>
      </div>
      <NotableList people={people} loading={loading} onNavigate={onNavigate} />
    </div>
  );
};
