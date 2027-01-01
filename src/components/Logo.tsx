import React from 'react';

/** The A of AlumniSphere: also a campus gate, with someone standing in it. Original files are in public/brand. */
export const LogoMark: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 100 100" aria-hidden="true" className={`logo-mark ${className}`}>
    <path className="logo-gate" d="M2 96L26.31 24A25 25 0 0 1 73.69 24L98 96H72V74A22 22 0 0 0 28 74V96z" />
    <circle className="logo-person" cx="50" cy="32" r="13.5" />
  </svg>
);
