import { getUniversityInfo } from '../data/universityInfo';

export type Point = [lat: number, lng: number];

const key = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');

const COUNTRY_NAMES: Record<string, string> = {
  usa: 'unitedstates', us: 'unitedstates', unitedstatesofamerica: 'unitedstates', america: 'unitedstates',
  uk: 'unitedkingdom', england: 'unitedkingdom', scotland: 'unitedkingdom', greatbritain: 'unitedkingdom',
  uae: 'unitedarabemirates', turkey: 'turkiye', korea: 'southkorea', ksa: 'saudiarabia', czechrepublic: 'czechia',
};
/** New spellings of places that the city list knows by their old ones. */
const CITY_NAMES: Record<string, string> = { chattogram: 'chittagong', cumilla: 'comilla', bogura: 'bogra', jashore: 'jessore', barishal: 'barisal' };
const countryKey = (name: string) => COUNTRY_NAMES[key(name)] || key(name);

export interface Places {
  country: (name?: string) => Point | null;
  city: (city?: string, country?: string) => Point | null;
  campus: (university?: string) => Point | null;
}

let cached: Promise<Places> | null = null;

/** Where countries and larger cities are. Loaded only on pages that draw a globe. */
export const loadPlaces = (): Promise<Places> => (cached ||= Promise.all([
  import('../data/countryPoints.json'),
  import('../data/cityPoints.json'),
]).then(([countries, cities]) => {
  const countryPoints = countries.default as unknown as Record<string, Point>;
  const cityText = cities.default as Record<string, string>;
  const rows = new Map<string, Array<[string, Point]>>();
  const citiesOf = (country: string) => {
    if (!rows.has(country)) {
      rows.set(country, (cityText[country] || '').split(';').filter(Boolean).map((row) => {
        const [name, lat, lng] = row.split(',');
        return [name, [Number(lat), Number(lng)]];
      }));
    }
    return rows.get(country)!;
  };
  const places: Places = {
    country: (name) => (name && countryPoints[countryKey(name)]) || null,
    city: (city, country) => {
      if (!city || !country) return null;
      const list = citiesOf(countryKey(country));
      const names = [city, city.split(',')[0]].map(key).map((name) => CITY_NAMES[name] || name).filter((name) => name.length > 2);
      const exact = list.find(([name]) => names.includes(name));
      // American cities carry their state at the end: "austintx".
      const american = countryKey(country) === 'unitedstates' && !city.includes(',') ? list.find(([name]) => name.slice(0, -2) === names[0]) : undefined;
      return (exact || american)?.[1] || null;
    },
    campus: (university) => {
      const info = getUniversityInfo(university);
      if (!info) return null;
      const parts = [...info.location.split(',').reverse(), info.division];
      for (const part of parts) {
        const found = places.city(part.trim(), 'Bangladesh');
        if (found) return found;
      }
      return null;
    },
  };
  return places;
}).catch((error) => {
  cached = null;
  throw error;
}));

/** Distance over the surface of the earth. */
export function kilometres([lat1, lng1]: Point, [lat2, lng2]: Point): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** The point in the middle of the shortest way between two places. */
export function halfway([lat1, lng1]: Point, [lat2, lng2]: Point): Point {
  const rad = Math.PI / 180;
  const sum = [[lat1, lng1], [lat2, lng2]].reduce(
    ([x, y, z], [lat, lng]) => [x + Math.cos(lat * rad) * Math.cos(lng * rad), y + Math.cos(lat * rad) * Math.sin(lng * rad), z + Math.sin(lat * rad)],
    [0, 0, 0]
  );
  return [Math.atan2(sum[2], Math.hypot(sum[0], sum[1])) / rad, Math.atan2(sum[1], sum[0]) / rad];
}
