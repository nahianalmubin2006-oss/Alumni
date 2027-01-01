import { motionAllowed } from './motion';

const CAP = '<svg viewBox="0 0 48 40" width="100%"><path d="M12 19v9c0 3 5.500 6 12 6s12-3 12-6v-9l-12 6z" fill="#183789"/><path d="M24 5 2 15l22 10 22-10z" fill="#345cc6"/><path d="M24 15 41 18v11" fill="none" stroke="#ffc23d" stroke-width="2.500" stroke-linecap="round"/><circle cx="41" cy="31" r="3" fill="#ffc23d"/></svg>';

/** A moment worth celebrating: caps fly up from where it happened and fall out of sight. */
export function throwCaps(from?: Element | null) {
  if (!motionAllowed()) return;
  const box = from?.getBoundingClientRect();
  const [x, y] = box ? [box.left + box.width / 2, box.top + box.height / 2] : [window.innerWidth / 2, window.innerHeight * 0.72];
  const sky = document.createElement('div');
  sky.className = 'cap-sky';
  sky.setAttribute('aria-hidden', 'true');
  document.body.append(sky);
  const flights = Array.from({ length: 16 }, (_, index) => {
    const cap = document.createElement('span');
    const size = 26 + Math.random() * 26;
    Object.assign(cap.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px` });
    cap.innerHTML = CAP;
    sky.append(cap);
    const across = (index / 15 - 0.5) * Math.min(window.innerWidth, 620) * 0.95 + (Math.random() - 0.5) * 50;
    const up = Math.min(y - 20, 240 + Math.random() * 230);
    const turn = (Math.random() - 0.5) * 760;
    return cap.animate([
      { transform: 'translate(0, 0) scale(0.3)', opacity: 1, easing: 'cubic-bezier(0.15, 0.75, 0.4, 1)' },
      { transform: `translate(${across * 0.62}px, ${-up}px) rotate(${turn * 0.55}deg)`, opacity: 1, offset: 0.42, easing: 'cubic-bezier(0.55, 0, 0.85, 0.4)' },
      { transform: `translate(${across}px, ${window.innerHeight - y + 80}px) rotate(${turn}deg)`, opacity: 1 },
    ], { duration: 1900 + Math.random() * 500, delay: Math.random() * 130, fill: 'both' }).finished;
  });
  void Promise.allSettled(flights).then(() => sky.remove());
}
