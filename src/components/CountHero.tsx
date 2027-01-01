import React, { useEffect, useRef, useState } from 'react';
import { CountUp } from '../motion/CountUp';
import { motionAllowed } from '../motion/motion';

/** A number that rolls up from zero like the counter of an old car: every digit is a turning wheel. */
export const Odometer: React.FC<{ value: number }> = ({ value }) => {
  const [rolling, setRolling] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setRolling(true)));
    return () => cancelAnimationFrame(frame);
  }, []);
  const digits = String(value).split('').map(Number);
  return (
    <span className="odometer">
      <span className="sr-only">{value.toLocaleString()}</span>
      {digits.map((digit, index) => {
        const place = digits.length - 1 - index;
        // The last digit turns most often, as on a real counter.
        const turns = Math.max(0, digits.length - 1 - place);
        return (
          <React.Fragment key={place}>
            <span aria-hidden="true" className="odometer-wheel">
              <span
                style={{
                  transform: `translateY(${rolling ? -(turns * 10 + digit) : 0}em)`,
                  transitionDuration: `${1100 + index * 220}ms`,
                }}
              >
                {Array.from({ length: (digits.length) * 10 + 10 }, (_, i) => <i key={i}>{i % 10}</i>)}
              </span>
            </span>
            {place > 0 && place % 3 === 0 && <span aria-hidden="true" className="odometer-comma">,</span>}
          </React.Fragment>
        );
      })}
    </span>
  );
};

/** A row that glides past without end. It rushes by while the number counts, then calms down. */
export const Marquee: React.FC<{ children: React.ReactNode; reverse?: boolean; seconds?: number }> = ({ children, reverse, seconds = 70 }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = ref.current;
    if (!row || !motionAllowed()) return;
    const [glide] = row.getAnimations();
    if (!glide) return;
    // A second, short movement on the box around it: the rush while the number counts.
    row.parentElement!.animate(
      [{ transform: `translateX(${reverse ? -600 : 600}px)` }, { transform: 'none' }],
      { duration: 2100, easing: 'cubic-bezier(0.12, 0.8, 0.2, 1)' }
    );
    // Nothing moves while it cannot be seen.
    const watcher = new IntersectionObserver(([entry]) => (entry.isIntersecting ? glide.play() : glide.pause()));
    watcher.observe(row.closest('.marquee')!);
    return () => watcher.disconnect();
  }, [reverse]);
  return (
    <div className="marquee" aria-hidden="true">
      <div>
        {/* Starts halfway round, so there is always more of the row on both sides. */}
        <div ref={ref} className="marquee-row" style={{ animationDuration: `${seconds}s`, animationDelay: `${-seconds / 2}s`, animationDirection: reverse ? 'reverse' : 'normal' }}>
          <div>{children}</div>
          <div>{children}</div>
        </div>
      </div>
    </div>
  );
};

interface CountHeroProps {
  title: string;
  total: number;
  /** What is being counted, such as "universities in one place". */
  unit: string;
  text: string;
  facts?: Array<[label: string, value: number]>;
  /** Shown above the title, such as a way back. */
  before?: React.ReactNode;
  children?: React.ReactNode;
}

/** The opening of a big list: how much is in here, counted up from zero. */
export const CountHero: React.FC<CountHeroProps> = ({ title, total, unit, text, facts = [], before, children }) => (
  <section className="count-hero">
    <div className="max-w-7xl mx-auto px-5 sm:px-6">
      {before}
      <h1 className="display text-xl sm:text-2xl font-bold">{title}</h1>
      <div className="lg:flex lg:items-end lg:justify-between lg:gap-12">
        <p className="mt-1 flex flex-wrap items-baseline gap-x-4">
          <span className="count-hero-number display"><Odometer value={total} /></span>
          <span className="display text-2xl sm:text-4xl font-bold leading-none pb-2">{unit}</span>
        </p>
        <div className="lg:max-w-md lg:pb-4">
          <p className="mt-2 text-base sm:text-lg text-white/85">{text}</p>
          {facts.length > 0 && (
            <dl className="mt-4 flex flex-wrap gap-x-7 gap-y-2">
              {facts.map(([label, value]) => (
                <div key={label} className="flex items-baseline gap-1.5">
                  <dd className="order-first text-lg font-bold text-marigold"><CountUp value={value} /></dd>
                  <dt className="text-sm text-white/80">{label}</dt>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </div>
    {children && <div className="mt-6 sm:mt-8 space-y-3">{children}</div>}
  </section>
);
