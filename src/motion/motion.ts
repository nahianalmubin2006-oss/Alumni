import { useEffect, useRef, type RefObject } from 'react';
import { flushSync } from 'react-dom';

/** People can switch animation off in their phone or computer settings. Everything here respects that. */
export const motionAllowed = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** Blocks that arrive one after another. Something inside another block moves together with it. */
const ARRIVES = '.card, .phone-card, .section-title, .swipe > li, .phone-facts > div, .divide-slate-200 > *, [data-arrive], [data-grow]';

/**
 * Lets the parts of a page arrive as they come into view. Nothing is hidden by the stylesheet: an
 * element waits only once this code holds its animation, so without it the page is simply complete.
 */
export function useArrivals(page: string) {
  useEffect(() => {
    const main = document.querySelector('main');
    if (!main || !motionAllowed()) return;
    const openedAt = performance.now();
    const seen = new WeakSet<Element>();
    const waiting = new Map<Element, Animation>();

    const watcher = new IntersectionObserver(
      (entries) => {
        entries
          .filter((entry) => entry.isIntersecting)
          .forEach((entry, index) => {
            const animation = waiting.get(entry.target);
            watcher.unobserve(entry.target);
            waiting.delete(entry.target);
            if (animation) window.setTimeout(() => animation.play(), Math.min(index, 8) * 65);
          });
      },
      { rootMargin: '0px 0px -6% 0px' }
    );

    const collect = () => {
      const isOpening = performance.now() - openedAt < 1200;
      main.querySelectorAll(ARRIVES).forEach((element) => {
        if (seen.has(element)) return;
        seen.add(element);
        const grows = element.hasAttribute('data-grow');
        if (!grows && element.parentElement?.closest(ARRIVES)) return;
        // Results that change under someone's hands, such as while typing, just appear.
        const isLively = Boolean(element.parentElement?.hasAttribute('data-lively'));
        if (!isOpening && !isLively && element.getBoundingClientRect().top < window.innerHeight) return;
        const animation = element.animate(
          grows
            ? [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }]
            : [{ opacity: 0, transform: 'translateY(28px) scale(0.97)' }, { opacity: 1, transform: 'none' }],
          { duration: grows ? 900 : 620, easing: EASE, fill: 'backwards' }
        );
        animation.pause();
        waiting.set(element, animation);
        if (isLively) bloomLogo(element, animation);
        watcher.observe(element);
      });
    };

    collect();
    const changes = new MutationObserver(collect);
    changes.observe(main, { childList: true, subtree: true });
    return () => {
      changes.disconnect();
      watcher.disconnect();
      waiting.forEach((animation) => animation.cancel());
    };
  }, [page]);
}

/** The logo of a card springs up once the card is there and the picture has really loaded. */
function bloomLogo(card: Element, arrival: Animation) {
  const picture = card.querySelector<HTMLImageElement>('.logo-tile img');
  if (!picture) return;
  const bloom = picture.animate(
    [
      { opacity: 0, transform: 'scale(0.3) rotate(-25deg)' },
      { opacity: 1, transform: 'scale(1.14) rotate(5deg)', offset: 0.6 },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 700, easing: 'ease-out', fill: 'backwards' }
  );
  bloom.pause();
  const loaded = picture.complete ? Promise.resolve() : new Promise<void>((resolve) => {
    picture.addEventListener('load', () => resolve(), { once: true });
    picture.addEventListener('error', () => resolve(), { once: true });
  });
  // A cancelled arrival means the page was left; the logo then simply shows.
  Promise.all([arrival.finished, loaded]).then(() => bloom.play(), () => bloom.cancel());
}

/** Changes page with a soft cross-fade. A tapped logo travels to its place on the university page. */
export function changePage(update: () => void, toUniversity: boolean, ready?: Promise<void>) {
  if (!document.startViewTransition || !motionAllowed()) {
    update();
    return;
  }
  const logo = toUniversity ? document.activeElement?.querySelector<HTMLElement>('.logo-tile, img') : null;
  if (logo) logo.style.setProperty('view-transition-name', 'university-logo');
  const transition = document.startViewTransition(async () => {
    // A slow connection gets the waiting picture of the page rather than a frozen screen.
    await Promise.race([ready, new Promise((resolve) => setTimeout(resolve, 600))]);
    logo?.style.removeProperty('view-transition-name');
    flushSync(update);
  });
  // Tapping again skips the running change; that is not an error.
  transition.ready.catch(() => undefined);
  transition.finished.catch(() => undefined);
}

/** Runs `tick` on every frame, but only while the element can be seen. */
export function whileVisible(element: Element, tick: (elapsed: number) => void) {
  let frame = 0;
  let last = 0;
  const loop = (now: number) => {
    tick(Math.min(now - last, 50));
    last = now;
    frame = requestAnimationFrame(loop);
  };
  const watcher = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry.isIntersecting) {
      last = performance.now();
      frame = requestAnimationFrame(loop);
    }
  });
  watcher.observe(element);
  return () => {
    watcher.disconnect();
    cancelAnimationFrame(frame);
  };
}

/** Moves a swipeable row slowly by itself, back and forth. A touch hands it over for a while. */
export function useDrift<T extends HTMLElement>(pixelsPerSecond = 24): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    const row = ref.current;
    if (!row || !motionAllowed()) return;
    let position = 0;
    let direction = 1;
    let restUntil = performance.now() + 1500;
    const rest = () => {
      restUntil = performance.now() + 4000;
      row.style.scrollSnapType = '';
    };
    const stop = whileVisible(row, (elapsed) => {
      const end = row.scrollWidth - row.clientWidth;
      if (end < 8) return;
      if (performance.now() < restUntil) {
        position = row.scrollLeft;
        return;
      }
      row.style.scrollSnapType = 'none';
      position += (direction * pixelsPerSecond * elapsed) / 1000;
      if (position >= end || position <= 0) direction = position <= 0 ? 1 : -1;
      row.scrollLeft = position;
    });
    const events = ['pointerdown', 'touchstart', 'touchmove', 'wheel', 'focusin'] as const;
    events.forEach((name) => row.addEventListener(name, rest, { passive: true }));
    return () => {
      stop();
      events.forEach((name) => row.removeEventListener(name, rest));
    };
  }, [pixelsPerSecond]);
  return ref;
}

/** Lights up the children of a list one at a time, in no fixed order. */
export function useSpotlight<T extends HTMLElement>(ref: RefObject<T | null>, every = 1500) {
  useEffect(() => {
    const list = ref.current;
    if (!list || !motionAllowed()) return;
    let waited = 0;
    let lit: Element | null = null;
    const stop = whileVisible(list, (elapsed) => {
      waited += elapsed;
      if (waited < every || list.matches(':hover')) return;
      waited = 0;
      const box = list.getBoundingClientRect();
      const choices = [...list.children].filter((child) => {
        const { left, right, top, bottom } = child.getBoundingClientRect();
        return child !== lit && top > 60 && bottom < window.innerHeight - 40 && left >= Math.max(0, box.left - 1) && right <= Math.min(window.innerWidth, box.right + 1);
      });
      lit?.classList.remove('is-lit');
      lit = choices[Math.floor(Math.random() * choices.length)] || null;
      lit?.classList.add('is-lit');
    });
    return () => {
      stop();
      lit?.classList.remove('is-lit');
    };
  }, [ref, every]);
}

/** Types example searches into an empty search box until someone starts using it. */
export function useTypedExamples(examples: string[], prefix = 'Try '): RefObject<HTMLInputElement | null> {
  const ref = useRef<HTMLInputElement>(null);
  const list = examples.join('|');
  useEffect(() => {
    const input = ref.current;
    if (!input || !motionAllowed()) return;
    const original = input.placeholder;
    const words = list.split('|');
    let word = 0;
    let letters = 0;
    let wait = 1800;
    let erasing = false;
    const stop = whileVisible(input, (elapsed) => {
      wait -= elapsed;
      if (wait > 0 || input.value || document.activeElement === input) return;
      letters += erasing ? -1 : 1;
      input.placeholder = `${prefix}${words[word].slice(0, letters)}`;
      wait = erasing ? 32 : 85;
      if (!erasing && letters === words[word].length) {
        erasing = true;
        wait = 1700;
      } else if (erasing && letters === 0) {
        erasing = false;
        word = (word + 1) % words.length;
        wait = 300;
      }
    });
    return () => {
      stop();
      input.placeholder = original;
    };
  }, [list, prefix]);
  return ref;
}
