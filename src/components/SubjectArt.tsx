import React from 'react';

/** A small drawing for each popular subject. Parts marked with a class move while the tile is lit. */
const ART: Record<string, { tone: 'blue' | 'gold' | 'navy' | 'sky'; drawing: React.ReactNode }> = {
  'computer science and engineering': {
    tone: 'blue',
    drawing: <><path className="line" d="M22 20 8 32l14 12M42 20l14 12-14 12" /><path className="line accent art-blink" d="M36 14 28 50" /></>,
  },
  english: {
    tone: 'gold',
    drawing: <><path className="line" d="M32 16C24 10 14 10 6 13v36c8-3 18-3 26 3 8-6 18-6 26-3V13c-8-3-18-3-26 3zv36" /><path className="line accent art-draw" d="M13 23c4-1 8-1 12 1M13 32c4-1 8-1 12 1M39 24c4-2 8-2 12-1M39 33c4-2 8-2 12-1" /></>,
  },
  'electrical and electronic engineering': {
    tone: 'navy',
    drawing: <><path className="line art-draw" d="M4 32h12l5-12 8 24 7-18 4 6h20" /><path className="solid art-blink" d="M36 2 24 20h9l-3 14 14-20h-9z" /></>,
  },
  'business administration': {
    tone: 'sky',
    drawing: <><path className="line" d="M8 20h48v34H8zM24 20v-8h16v8" /><path className="line accent art-draw" d="M8 34c16 7 32 7 48 0" /><path className="solid art-bob" d="M27 32h10v10H27z" /></>,
  },
  law: {
    tone: 'sky',
    drawing: <><path className="line" d="M32 10v44M20 54h24" /><g className="art-tip"><path className="line" d="M10 18h44" /><path className="solid" d="M2 34h18a9 9 0 0 1-18 0zM44 34h18a9 9 0 0 1-18 0z" /><path className="line" d="m11 18-8 16M11 18l8 16M53 18l-8 16M53 18l8 16" /></g></>,
  },
  economics: {
    tone: 'blue',
    drawing: <><path className="line" d="M6 56h52" /><path className="ink art-grow" d="M10 36h10v16H10z" /><path className="ink art-grow art-second" d="M26 26h10v26H26z" /><path className="solid art-grow art-third" d="M42 12h10v40H42z" /></>,
  },
  pharmacy: {
    tone: 'gold',
    drawing: <g className="art-tip"><path className="line" d="M12 40 36 16a11 11 0 0 1 16 16L28 56a11 11 0 0 1-16-16z" /><path className="solid" d="m25 29 14 14 11-11A10 10 0 0 0 36 18z" /></g>,
  },
  mathematics: {
    tone: 'navy',
    drawing: <><path className="line art-bob" d="M8 18h16M16 10v16M40 18h16" /><path className="line accent art-spin" d="m10 42 12 12M22 42 10 54" /><path className="line art-blink" d="M40 48h16M48 40v0M48 56v0" /></>,
  },
  'civil engineering': {
    tone: 'navy',
    drawing: <><path className="line art-draw" d="M4 46h56M10 46V20M54 46V20M10 20c10 24 34 24 44 0M4 30l6-10M60 30l-6-10" /><path className="line accent art-grow" d="M21 46V34M32 46v-8M43 46V34" /></>,
  },
  bangla: {
    tone: 'sky',
    drawing: <><text className="ink art-bob" x="32" y="42" textAnchor="middle" fontSize="38" fontWeight="700">অ</text><path className="line accent art-draw" d="M10 56c14-6 30 4 44-2" /></>,
  },
  physics: {
    tone: 'blue',
    drawing: <><g className="art-spin">{[0, 60, 120].map((turn) => <ellipse key={turn} className="line" cx="32" cy="32" rx="27" ry="10" style={{ transform: `rotate(${turn}deg)` }} />)}</g><circle className="solid" cx="32" cy="32" r="6" /></>,
  },
  chemistry: {
    tone: 'gold',
    drawing: <><path className="line" d="M25 8h14M28 8v16L12 50c-2 4 0 6 4 6h32c4 0 6-2 4-6L36 24V8" /><path className="solid" d="M20 42h24l5 9c1 2 0 3-2 3H17c-2 0-3-1-2-3z" /><circle className="solid art-rise" cx="29" cy="36" r="3" /><circle className="solid art-rise art-second" cx="36" cy="33" r="2.4" /></>,
  },
  architecture: {
    tone: 'blue',
    drawing: <><path className="line art-draw" d="M6 56h52M12 56V28L32 10l20 18v28" /><path className="line accent art-grow" d="M26 56V40h12v16" /></>,
  },
  agronomy: {
    tone: 'sky',
    drawing: <><path className="line" d="M32 58V30" /><g className="art-grow"><path className="solid" d="M32 34C32 18 42 10 56 10c0 16-8 24-24 24z" /><path className="line" d="M32 44c0-12-8-18-22-18 0 12 8 18 22 18z" /></g></>,
  },
};

const artKey = (name: string) => name.toLowerCase().replace(/&/g, 'and').replace(/\s+/g, ' ').trim();
export const hasArt = (name: string) => artKey(name) in ART;
export const toneOf = (name: string) => ART[artKey(name)]?.tone || 'blue';
export const SubjectArt: React.FC<{ name: string }> = ({ name }) => (
  <svg viewBox="0 0 64 64" aria-hidden="true" className="subject-art">{ART[artKey(name)]?.drawing}</svg>
);
