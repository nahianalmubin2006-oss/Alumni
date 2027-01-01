import React, { useState } from 'react';

const initials = (name: string) =>
  name.replace(/\b(Md|Mohammad|Dr|Prof|Engr)\.?\s/gi, '').split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join('').toUpperCase();

/** A person's photo, or their initials on a colour that always stays the same for that name. */
export const Face: React.FC<{ name: string; photo?: string; className?: string }> = ({ name, photo, className = 'w-12 h-12 text-base' }) => {
  const [failed, setFailed] = useState(false);
  if (photo && !failed) return <img src={photo} alt="" loading="lazy" onError={() => setFailed(true)} className={`face object-cover ${className}`} />;
  const tone = [...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 5;
  return <span aria-hidden="true" className={`face face-${tone} ${className}`}>{initials(name)}</span>;
};
