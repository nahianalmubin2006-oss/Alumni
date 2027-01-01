import { NAMES } from './store';
import type { Kind } from './types';

const KEY = 'come-back';

/** Someone who had to join first is led back to what they came for. Forgotten when the window closes. */
export const rememberPlace = (kind: string, id?: string) => { try { sessionStorage.setItem(KEY, JSON.stringify({ kind, id })); } catch { /* they can find it again */ } };
export const forgetPlace = () => { try { sessionStorage.removeItem(KEY); } catch { /* nothing was kept */ } };
export function placeLeft(): { kind: string; id?: string; label: string } | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (kept?.kind === 'alumniProfile' && kept.id) return { kind: kept.kind, id: String(kept.id), label: 'Back to that profile' };
    if (kept?.kind === 'notableAlumni') return { kind: kept.kind, label: 'Back to the list' };
    if (!kept || !(kept.kind in NAMES)) return null;
    return { kind: kept.kind, id: kept.id ? String(kept.id) : undefined, label: kept.id ? `Back to the ${NAMES[kept.kind as Kind]}` : `Back to ${kept.kind}` };
  } catch {
    return null;
  }
}
