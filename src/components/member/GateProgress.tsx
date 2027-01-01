import React, { useId } from 'react';

const GATE = 'M2 96L26.31 24A25 25 0 0 1 73.69 24L98 96H72V74A22 22 0 0 0 28 74V96z';

/**
 * The gate of the logo, built brick by brick. Each answer lays one, from the ground up, and the
 * person who stands in it at the end is the member.
 */
export const GateProgress: React.FC<{ bricks: boolean[]; photo?: string; className?: string }> = ({ bricks, photo, className = '' }) => {
  const id = useId().replace(/:/g, '');
  const laid = bricks.filter(Boolean).length;
  const rows = Math.ceil(bricks.length / 2);
  const height = 92 / rows;
  const complete = laid === bricks.length;
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={`${laid} of ${bricks.length} parts of your profile are done`} className={`gate-progress ${complete ? 'is-complete' : ''} ${className}`}>
      <defs>
        <clipPath id={`${id}gate`}><path d={GATE} /></clipPath>
        <clipPath id={`${id}face`}><circle cx="50" cy="32" r="13.5" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}gate)`}>
        {bricks.map((isLaid, index) => {
          const row = Math.floor(index / 2);
          // An odd number of bricks ends with one wide stone on top.
          const isTop = bricks.length % 2 === 1 && index === bricks.length - 1;
          return (
            <rect
              key={index}
              x={isTop || index % 2 === 0 ? 0 : 50.7}
              y={97 - (row + 1) * height + 1.4}
              width={isTop ? 100 : 49.3}
              height={height - 1.4}
              className={`gate-brick ${isLaid ? 'is-laid' : ''} ${index === laid - 1 ? 'is-newest' : ''}`}
            />
          );
        })}
      </g>
      <circle cx="50" cy="32" r="15" className="gate-gap" />
      <g key={photo ? 'face' : 'empty'} className={photo ? 'gate-face' : ''}>
        {photo
          ? <image href={photo} x="36.5" y="18.5" width="27" height="27" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}face)`} />
          : <circle cx="50" cy="32" r="12.6" className={complete ? 'gate-person' : 'gate-person is-waiting'} />}
      </g>
    </svg>
  );
};
