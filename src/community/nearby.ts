import type { AlumniRecord } from '../types';
import { kilometres, type Places, type Point } from '../utils/geo';

export interface Neighbour { person: AlumniRecord; city: string; distance: number; at: Point }

/** Graduates whose city is within reach, those of the same university first, then the closest. */
export function neighbours(people: AlumniRecord[], places: Places, here: Point, reach: number, university = ''): Neighbour[] {
  return people
    .flatMap((person) => {
      const at = places.city(person.city, person.country);
      if (!at) return [];
      const distance = kilometres(here, at);
      return distance <= reach ? [{ person, city: (person.city || '').split(',')[0], distance, at }] : [];
    })
    .sort((a, b) => Number(b.person.university === university) - Number(a.person.university === university) || a.distance - b.distance || a.person.name.localeCompare(b.person.name));
}

const hash = (text: string) => [...text].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);

/**
 * Where someone stands on the radar, in percent. Direction and distance are those of their city.
 * People of one city share a point on the map, so they are spread around it; nobody's street is known.
 */
export function radarSpot({ person, at }: Neighbour, here: Point, reach: number, index: number): { x: number; y: number } {
  const east = (at[1] - here[1]) * Math.cos((here[0] * Math.PI) / 180) * 111;
  const north = (at[0] - here[0]) * 111;
  const far = Math.hypot(east, north);
  const same = far < 15;
  const angle = same ? index * 2.399963 + (hash(person.id) % 40) / 100 : Math.atan2(north, east) + ((hash(person.id) % 100) - 50) / 160;
  const radius = same ? 15 + ((index * 7) % 29) : 18 + Math.min(1, Math.sqrt(far / reach)) * 26;
  return { x: 50 + Math.cos(angle) * radius, y: 50 - Math.sin(angle) * radius };
}
