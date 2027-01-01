import React, { useEffect, useRef, useState } from 'react';
import type { Point } from '../utils/geo';
import { motionAllowed, whileVisible } from './motion';

export interface GlobePoint {
  key: string;
  at: Point;
  /** What the little flag says when the globe stops here. */
  label: string;
  count?: number;
}

interface GlobeProps {
  points: GlobePoint[];
  /** Where every line begins. */
  home: Point;
  /** Turns here and stays, instead of travelling from place to place. */
  active?: string;
  /** Faces this point, so that both ends of a long line can be seen. */
  look?: Point;
  onPick?: (key: string) => void;
  className?: string;
}

type Vector = [number, number, number];
const RAD = Math.PI / 180;
const toVector = ([lat, lng]: Point): Vector => [Math.cos(lat * RAD) * Math.sin(lng * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lng * RAD)];
const STEPS = 44;

/** The great circle between two places, lifted off the ground in the middle. */
function arcBetween(from: Vector, to: Vector): Float32Array {
  const angle = Math.acos(Math.min(1, Math.max(-1, from[0] * to[0] + from[1] * to[1] + from[2] * to[2])));
  const path = new Float32Array((STEPS + 1) * 3);
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const [a, b] = angle < 0.001 ? [1 - t, t] : [Math.sin((1 - t) * angle) / Math.sin(angle), Math.sin(t * angle) / Math.sin(angle)];
    const lift = 1 + Math.sin(t * Math.PI) * Math.min(0.2, angle * 0.16);
    for (let axis = 0; axis < 3; axis++) path[i * 3 + axis] = (from[axis] * a + to[axis] * b) * lift;
  }
  return path;
}

/** The land of the earth as dots, loaded once for every globe. */
let land: Promise<Float32Array> | null = null;
const loadLand = () => (land ||= import('../data/landDots.json').then(({ default: dots }) => {
  const list = dots as number[];
  const vectors = new Float32Array((list.length / 2) * 3);
  for (let i = 0; i < list.length; i += 2) vectors.set(toVector([list[i], list[i + 1]]), (i / 2) * 3);
  return vectors;
}));

/**
 * A turning globe with a line from home to every place. It visits the places one after another until
 * someone takes hold of it. Dots and lines are drawn on one canvas; the places are real buttons.
 */
export const Globe: React.FC<GlobeProps> = ({ points, home, active, look, onPick, className = '' }) => {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [visited, setVisited] = useState('');
  const shown = active || visited;
  const live = useRef({ active, shown, look });
  live.current = { active, shown, look };
  const signature = points.map((point) => `${point.key}${point.count || ''}`).join('|') + home.join();

  useEffect(() => {
    const frame = box.current;
    const sheet = canvas.current;
    const pen = sheet?.getContext('2d');
    if (!frame || !sheet || !pen) return;
    const moves = motionAllowed();
    const start = toVector(home);
    const places = points.map((point) => ({ ...point, vector: toVector(point.at), arc: arcBetween(start, toVector(point.at)), home: point.at[0] === home[0] && point.at[1] === home[1] }));
    const pins = [...frame.querySelectorAll<HTMLElement>('.globe-pin')];
    let dots: Float32Array = new Float32Array(0);
    loadLand().then((loaded) => { dots = loaded; }).catch(() => undefined);

    let lng = home[1] - (moves ? 70 : 0);
    let lat = 14;
    let speed = 0;
    let time = 0;
    let stop = -1;
    let waited = 1200;
    let holding = false;
    let restUntil = 0;
    let size = 0;
    let scale = 1;
    const fit = () => {
      size = frame.clientWidth;
      scale = Math.min(window.devicePixelRatio || 1, 1.5);
      sheet.width = sheet.height = Math.round(size * scale);
    };
    fit();
    const resized = new ResizeObserver(fit);
    resized.observe(frame);

    const draw = (elapsed: number) => {
      time += elapsed;
      const now = performance.now();
      const wanted = live.current.active;
      if (!holding && now > restUntil) {
        waited += elapsed;
        if (moves && !wanted && places.length > 0 && waited > 3400) {
          waited = 0;
          stop = (stop + 1) % places.length;
          setVisited(places[stop].key);
        }
        const target = places.find((place) => place.key === (wanted || live.current.shown));
        if (target) {
          const [toLat, toLng] = live.current.look || [target.at[0] * 0.62, target.at[1]];
          const turn = ((((toLng - lng + 180) % 360) + 360) % 360) - 180;
          const ease = moves ? 1 - Math.exp(-elapsed / 480) : 1;
          lng += turn * ease;
          lat += (toLat - lat) * ease;
        } else if (moves) {
          lng -= elapsed * 0.006;
        }
      } else if (!holding && Math.abs(speed) > 0.001) {
        lng += speed * elapsed;
        speed *= Math.exp(-elapsed / 420);
      }

      const middle = size / 2;
      const radius = size * 0.4;
      const [sinA, cosA] = [Math.sin(-lng * RAD), Math.cos(-lng * RAD)];
      const [sinB, cosB] = [Math.sin(lat * RAD), Math.cos(lat * RAD)];
      const project = (x: number, y: number, z: number): Vector => {
        const turnedX = x * cosA + z * sinA;
        const turnedZ = z * cosA - x * sinA;
        return [middle + turnedX * radius, middle - (y * cosB - turnedZ * sinB) * radius, y * sinB + turnedZ * cosB];
      };
      pen.setTransform(scale, 0, 0, scale, 0, 0);
      pen.clearRect(0, 0, size, size);

      // Land, brighter towards the middle. Three passes keep colour changes few.
      const grain = Math.max(1.3, radius * 0.0125);
      const layers: number[][] = [[], [], []];
      for (let i = 0; i < dots.length; i += 3) {
        // Most of the work is here, so the far side is left out before anything else is worked out.
        const depth = dots[i + 1] * sinB + (dots[i + 2] * cosA - dots[i] * sinA) * cosB;
        if (depth < 0.04) continue;
        const [x, y] = project(dots[i], dots[i + 1], dots[i + 2]);
        layers[depth > 0.62 ? 2 : depth > 0.3 ? 1 : 0].push(x - grain / 2, y - grain / 2);
      }
      ['rgba(150,180,255,.28)', 'rgba(160,188,255,.55)', 'rgba(180,203,255,.9)'].forEach((colour, index) => {
        pen.fillStyle = colour;
        const spots = layers[index];
        for (let i = 0; i < spots.length; i += 2) pen.fillRect(spots[i], spots[i + 1], grain, grain);
      });

      pen.lineCap = 'round';
      places.forEach((place, index) => {
        if (place.home) return;
        const chosen = place.key === live.current.shown;
        const line = (from: number, to: number) => {
          pen.beginPath();
          let drawing = false;
          for (let i = Math.max(0, from); i <= Math.min(STEPS, to); i++) {
            const [x, y, z] = project(place.arc[i * 3], place.arc[i * 3 + 1], place.arc[i * 3 + 2]);
            // Behind the earth a line is only seen where it rises above the edge.
            const seen = z > 0 || Math.hypot(x - middle, y - middle) > radius;
            if (seen && drawing) pen.lineTo(x, y);
            else if (seen) pen.moveTo(x, y);
            drawing = seen;
          }
          pen.stroke();
        };
        pen.strokeStyle = chosen ? 'rgba(255,194,61,.95)' : 'rgba(190,208,255,.5)';
        pen.lineWidth = chosen ? 2.4 : 1.3;
        line(0, STEPS);
        if (moves) {
          const head = Math.floor((((time / 2600 + index * 0.37) % 1.35)) * STEPS);
          pen.strokeStyle = '#fff4d6';
          pen.lineWidth = chosen ? 3.4 : 2.2;
          line(head - 5, head);
        }
      });

      places.forEach((place, index) => {
        const pin = pins[index];
        if (!pin) return;
        const [x, y, z] = project(...place.vector);
        pin.style.transform = `translate(${x}px, ${y}px)`;
        pin.style.opacity = z > 0.05 ? '1' : '0';
        pin.style.pointerEvents = z > 0.05 ? '' : 'none';
      });
    };

    const grab = (event: PointerEvent) => {
      if (event.button !== 0) return;
      let [x, y, at] = [event.clientX, event.clientY, performance.now()];
      const began = x;
      holding = true;
      speed = 0;
      const pull = (move: PointerEvent) => {
        if (move.pointerId !== event.pointerId) return;
        const now = performance.now();
        const degrees = 90 / (size * 0.4);
        const turned = -(move.clientX - x) * degrees;
        lng += turned;
        lat = Math.min(80, Math.max(-50, lat + (move.clientY - y) * degrees * 0.6));
        speed = turned / Math.max(8, now - at);
        [x, y, at] = [move.clientX, move.clientY, now];
        if (Math.abs(x - began) > 6) frame.classList.add('is-held');
      };
      const release = () => {
        holding = false;
        restUntil = performance.now() + (Math.abs(x - began) > 6 ? 3500 : 0);
        // The click that ends a pull must not choose a country, so the mark goes a moment later.
        window.setTimeout(() => frame.classList.remove('is-held'), 30);
        window.removeEventListener('pointermove', pull);
        window.removeEventListener('pointerup', release);
        window.removeEventListener('pointercancel', release);
      };
      window.addEventListener('pointermove', pull, { passive: true });
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
    };
    frame.addEventListener('pointerdown', grab);
    const halt = whileVisible(frame, draw);
    return () => {
      halt();
      resized.disconnect();
      frame.removeEventListener('pointerdown', grab);
    };
    // The list is rebuilt on every render; its contents say when it really changed.
  }, [signature]);

  return (
    <div ref={box} className={`globe ${className}`}>
      <span className="globe-ball" aria-hidden="true" />
      <canvas ref={canvas} aria-hidden="true" />
      {points.map((point) => {
        const inside = (
          <>
            <i style={{ ['--dot' as string]: `${Math.min(1.25, 0.6 + Math.log10(point.count || 1) * 0.28)}rem` }} />
            <span className="globe-flag">{point.label}{point.count ? <b>{point.count}</b> : null}</span>
          </>
        );
        const look = `globe-pin ${shown === point.key ? 'is-shown' : ''}`;
        return onPick
          ? <button key={point.key} type="button" tabIndex={-1} className={look} aria-label={`${point.label}: ${point.count}`} onClick={() => !box.current?.classList.contains('is-held') && onPick(point.key)}>{inside}</button>
          : <span key={point.key} className={look}>{inside}</span>;
      })}
    </div>
  );
};
