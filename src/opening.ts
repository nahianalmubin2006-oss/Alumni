import { motionAllowed } from './motion/motion';

const SEEN = 'opening-seen';

/**
 * How long the opening stays, counted from the moment it could be seen. Long enough to read on a
 * first visit, shorter for someone coming back, and no longer than loading itself after that.
 */
export function openingTime(everSeen: boolean, seenThisVisit: boolean, motion: boolean): number {
  if (seenThisVisit) return 0;
  if (!motion) return everSeen ? 500 : 1200;
  return everSeen ? 1500 : 2600;
}

function remember(): number {
  try {
    const time = openingTime(localStorage.getItem(SEEN) !== null, sessionStorage.getItem(SEEN) !== null, motionAllowed());
    localStorage.setItem(SEEN, '1');
    sessionStorage.setItem(SEEN, '1');
    return time;
  } catch {
    // Storage is off, so every page load would look like a first visit. Keep it short.
    return 1500;
  }
}

const nextFrame = () => new Promise<void>((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  // A tab in the background draws no frames.
  setTimeout(resolve, 400);
});

/** Waits for the opening to be read, draws the site behind it, then walks in through the gate. */
export async function playOpening(drawSite: () => void) {
  const opening = document.querySelector<HTMLElement>('.opening');
  if (!opening) {
    drawSite();
    return;
  }
  const firstSeen = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? performance.now();
  const left = firstSeen + remember() - performance.now();
  if (left > 0) {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, left);
      // A tap or a key means "I have seen it".
      opening.addEventListener('pointerdown', () => resolve(), { once: true });
      window.addEventListener('keydown', () => resolve(), { once: true });
    });
  }

  drawSite();
  await nextFrame();
  opening.style.pointerEvents = 'none';
  const easing = 'cubic-bezier(0.6, 0, 0.3, 1)';
  if (motionAllowed()) {
    opening.querySelector('.opening-words')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
    opening.querySelector('.opening-mark')?.animate([{ transform: 'scale(1)' }, { transform: 'scale(16)' }], { duration: 720, easing, fill: 'forwards' });
  }
  const leaving = opening.animate([{ opacity: 1 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], { duration: motionAllowed() ? 720 : 250, fill: 'forwards' });
  setTimeout(() => opening.remove(), 1100);
  await leaving.finished.catch(() => undefined);
  opening.remove();
}
