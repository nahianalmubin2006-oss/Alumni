import React, { useEffect, useRef } from 'react';

interface AutoMoreProps {
  shown: number;
  total: number;
  onMore: () => void;
  /** After this many the list waits for a tap, so the bottom of a very long page can still be reached. */
  upTo?: number;
}

/** Sits under a long list and brings the next part just before the reader gets there. */
export const AutoMore: React.FC<AutoMoreProps> = ({ shown, total, onMore, upTo = Infinity }) => {
  const ref = useRef<HTMLDivElement>(null);
  const more = useRef(onMore);
  more.current = onMore;
  const automatic = shown < upTo;

  useEffect(() => {
    if (!ref.current || shown >= total || !automatic) return;
    const watcher = new IntersectionObserver(([entry]) => entry.isIntersecting && more.current(), { rootMargin: '0px 0px 700px 0px' });
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, [shown, total, automatic]);

  if (shown >= total) return null;
  return (
    <div ref={ref} className="mt-8 py-4 text-center text-sm text-slate-500">
      {automatic ? `${shown} of ${total}` : <button type="button" onClick={onMore} className="btn btn-secondary">Show more</button>}
    </div>
  );
};
