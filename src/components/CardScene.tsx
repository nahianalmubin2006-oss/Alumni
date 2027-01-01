import React, { useEffect, useRef } from 'react';
import { Check, Search } from 'lucide-react';

/** A small picture of what a part of the site does. It plays only while it can be seen. */
export const CardScene: React.FC<{ kind: 'find' | 'guide' | 'lead' }> = ({ kind }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scene = ref.current;
    if (!scene) return;
    const watcher = new IntersectionObserver(([entry]) => scene.classList.toggle('is-live', entry.isIntersecting), { threshold: 0.3 });
    watcher.observe(scene);
    return () => watcher.disconnect();
  }, []);
  return (
    <div ref={ref} aria-hidden="true" className={`scene scene-${kind}`}>
      {kind === 'find' && (
        <>
          <span className="scene-search"><Search className="w-4 h-4" /><span>Class of 2012</span></span>
          <span className="scene-faces">{[3, 1, 2, 4, 3].map((tone, i) => <i key={i} className={`face face-${tone}`} style={{ ['--i' as string]: i }}>{i === 2 ? <Check className="w-5 h-5" strokeWidth={3} /> : ''}</i>)}</span>
        </>
      )}
      {kind === 'guide' && (
        <>
          <span className="scene-says">Where should I start?</span>
          <span className="scene-says scene-answer">Let me tell you how I did.</span>
        </>
      )}
      {kind === 'lead' && (
        <svg viewBox="0 0 220 92">
          {[18, 34, 28, 52, 46, 74].map((height, i) => <rect key={i} x={8 + i * 36} y={88 - height} width="24" height={height} rx="7" className="scene-bar" style={{ ['--i' as string]: i }} />)}
          <path d="M20 62 56 46 92 50 128 26 164 32 200 8" fill="none" pathLength={1} className="scene-line" />
          <circle cx="200" cy="8" r="6.5" className="scene-goal" />
        </svg>
      )}
    </div>
  );
};
