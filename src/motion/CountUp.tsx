import React, { useEffect, useRef } from 'react';
import { motionAllowed } from './motion';

/** A number that counts up when it comes into view, and again from the old value when it changes. */
export const CountUp: React.FC<{ value: number }> = ({ value }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  const text = value.toLocaleString();

  useEffect(() => {
    const element = ref.current;
    if (!element || !motionAllowed()) return;
    const from = shown.current;
    let frame = 0;
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      watcher.disconnect();
      const start = performance.now();
      const step = (now: number) => {
        const progress = Math.min(1, (now - start) / 1100);
        shown.current = Math.round(from + (value - from) * (1 - (1 - progress) ** 4));
        element.textContent = shown.current.toLocaleString();
        if (progress < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    watcher.observe(element);
    return () => {
      watcher.disconnect();
      cancelAnimationFrame(frame);
      element.textContent = value.toLocaleString();
    };
  }, [value]);

  // Screen readers get the final number once, not every step on the way.
  return (
    <span className="tabular-nums">
      <span ref={ref} aria-hidden="true">{text}</span>
      <span className="sr-only">{text}</span>
    </span>
  );
};
