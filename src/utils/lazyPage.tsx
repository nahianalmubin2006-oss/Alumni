import React, { Suspense, lazy, useState } from 'react';

const RELOADED = 'page-reloaded-at';

/** After an update the old files are gone. Loading the page again fetches the new ones, once. */
function recover(error: unknown): never {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED) || 0) > 20000) {
      sessionStorage.setItem(RELOADED, String(Date.now()));
      window.location.reload();
    }
  } catch {
    // Without storage we cannot tell whether we already tried, so we do not loop.
  }
  throw error;
}

const Waiting = () => (
  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10" role="status" aria-label="Loading">
    <div className="h-12 w-2/3 max-w-md rounded-2xl bg-slate-100 animate-pulse" />
    <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-36 rounded-3xl bg-slate-100 animate-pulse" />)}
    </div>
  </div>
);

/** A page whose code is fetched when it is needed. `ready()` fetches it early, so a page change never shows a gap. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<P extends object>(load: () => Promise<React.ComponentType<P>>) {
  let loaded: React.ComponentType<P> | null = null;
  let loading: Promise<React.ComponentType<P>> | null = null;
  const fetchPage = () => (loading ??= load().then((page) => (loaded = page)));
  const Later = lazy(() => fetchPage().catch(recover).then((page) => ({ default: page as React.ComponentType<unknown> })));

  const Page = (props: P) => {
    const [View] = useState<React.ComponentType<P>>(() => loaded || (Later as unknown as React.ComponentType<P>));
    return <Suspense fallback={<Waiting />}><View {...props} /></Suspense>;
  };
  return Object.assign(Page, {
    ready: () => fetchPage().then(() => undefined, () => { loading = null; }),
  });
}
