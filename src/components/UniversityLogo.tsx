import React, { useEffect, useState } from 'react';
import { getUniversityLogo, universityInitials } from '../data/initialData';
import { getUniversityInfo } from '../data/universityInfo';

interface UniversityLogoProps {
  name: string;
  logoUrl?: string;
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showInitialsFallback?: boolean;
}

const SIZES = {
  xs: 'w-6 h-6 rounded-md text-[9px] p-0.5',
  sm: 'w-9 h-9 rounded-lg text-[11px] p-1',
  md: 'w-14 h-14 rounded-xl text-sm p-1.5',
  lg: 'w-18 h-18 rounded-2xl text-base p-2',
  xl: 'w-24 h-24 sm:w-30 sm:h-30 rounded-3xl text-2xl p-3',
};

export const UniversityLogo: React.FC<UniversityLogoProps> = ({
  name,
  logoUrl,
  className = '',
  size = 'md',
  showInitialsFallback = true,
}) => {
  const [failedSrc, setFailedSrc] = useState('');
  const [, setCustomVersion] = useState(0);

  useEffect(() => {
    const handler = () => {
      setFailedSrc('');
      setCustomVersion((v) => v + 1);
    };
    window.addEventListener('alumni-custom-logos-changed', handler);
    return () => window.removeEventListener('alumni-custom-logos-changed', handler);
  }, []);

  const src = getUniversityLogo(name, logoUrl);
  const base = `inline-flex items-center justify-center shrink-0 overflow-hidden select-none ${SIZES[size]} ${className}`;

  if (!src || src === failedSrc) {
    if (!showInitialsFallback) return null;
    const short = getUniversityInfo(name)?.short || '';
    return (
      <span className={`${base} bg-blue-50 text-blue-700 font-extrabold tracking-tight`} title={name}>
        {short && short.length <= 5 ? short : universityInitials(name || 'University')}
      </span>
    );
  }

  return (
    <span className={`${base} logo-tile`} title={name}>
      <img src={src} alt={`${name} logo`} onError={() => setFailedSrc(src)} className="w-full h-full object-contain" loading="lazy" />
    </span>
  );
};
