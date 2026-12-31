import React from 'react';

/** Where each cap starts, how high and how far it flies, its size and when it is thrown. */
const CAPS = [
  { left: 6, height: 78, drift: 40, size: 44, turn: 300, delay: 0 },
  { left: 20, height: 92, drift: -26, size: 34, turn: -240, delay: 0.16 },
  { left: 34, height: 70, drift: 34, size: 52, turn: 210, delay: 0.05 },
  { left: 47, height: 96, drift: -40, size: 38, turn: -330, delay: 0.24 },
  { left: 60, height: 82, drift: 30, size: 46, turn: 260, delay: 0.1 },
  { left: 73, height: 90, drift: -30, size: 32, turn: -200, delay: 0.3 },
  { left: 86, height: 74, drift: -44, size: 48, turn: 280, delay: 0.14 },
];

/** Graduation caps thrown into the air behind the headline, the way every batch does it. */
export const CapToss: React.FC = () => (
  <div aria-hidden="true" className="cap-toss">
    {CAPS.map((cap) => (
      <span
        key={cap.left}
        style={{
          left: `${cap.left}%`,
          width: cap.size,
          animationDelay: `${0.5 + cap.delay}s`,
          ['--drift' as string]: `${cap.drift}px`,
        }}
      >
        <span style={{ animationDelay: `${0.5 + cap.delay}s`, ['--height' as string]: `${-cap.height}%` }}>
          <svg viewBox="0 0 48 40" style={{ animationDelay: `${0.5 + cap.delay}s`, ['--turn' as string]: `${cap.turn}deg` }}>
            <path d="M12 19v9c0 3 5.5 6 12 6s12-3 12-6v-9l-12 6z" fill="#345cc6" />
            <path d="M24 5 2 15l22 10 22-10z" fill="#6f93ea" />
            <path d="M24 15 41 18v11" fill="none" stroke="#ffc23d" strokeWidth="2" strokeLinecap="round" />
            <circle cx="41" cy="31" r="2.6" fill="#ffc23d" />
          </svg>
        </span>
      </span>
    ))}
  </div>
);
