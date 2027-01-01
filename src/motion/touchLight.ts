import { motionAllowed } from './motion';

const PRESSABLE = '.btn, .phone-tabs button, .campus-card, .subject-tile, .subject-key-top, .phone-card, .news-actions > *, .segmented button';
const LIT = '.campus-card, .subject-tile, .btn-join, .lit-edge';

/** Light answers the finger: a soft ring where something is pressed, and a glow that follows the mouse. */
export function startTouchLight() {
  const press = (event: PointerEvent) => {
    const target = (event.target as Element).closest<HTMLElement>(PRESSABLE);
    if (!target || !motionAllowed() || event.button !== 0) return;
    const box = target.getBoundingClientRect();
    const size = Math.hypot(box.width, box.height) * 2;
    const ring = document.createElement('span');
    ring.className = 'press-ring';
    ring.setAttribute('aria-hidden', 'true');
    // Drawn over the page and cut to the shape of the button, so the button itself is left alone.
    Object.assign(ring.style, {
      left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px`,
      borderRadius: getComputedStyle(target).borderRadius,
    });
    const light = document.createElement('span');
    Object.assign(light.style, { left: `${event.clientX - box.left - size / 2}px`, top: `${event.clientY - box.top - size / 2}px`, width: `${size}px`, height: `${size}px` });
    ring.append(light);
    document.body.append(ring);
    light.animate([{ transform: 'scale(0)', opacity: 0.34 }, { transform: 'scale(1)', opacity: 0 }], { duration: 620, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
      .finished.finally(() => ring.remove());
  };
  const follow = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;
    const card = (event.target as Element).closest<HTMLElement>(LIT);
    if (!card) return;
    const box = card.getBoundingClientRect();
    card.style.setProperty('--light-x', `${event.clientX - box.left}px`);
    card.style.setProperty('--light-y', `${event.clientY - box.top}px`);
  };
  document.addEventListener('pointerdown', press, { passive: true });
  document.addEventListener('pointermove', follow, { passive: true });
}
