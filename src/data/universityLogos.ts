import { UNIVERSITY_LOGO_MAP } from './universityInfo';

export { UNIVERSITY_LOGO_MAP };

// In-memory & LocalStorage Cache for Custom Updated Logos
let memoryCustomLogos: Record<string, string> = {};

export function getCustomLogoMap(): Record<string, string> {
  if (typeof window === 'undefined') return memoryCustomLogos;
  try {
    const raw = localStorage.getItem('alumni_custom_uni_logos');
    const parsed = raw ? JSON.parse(raw) : {};
    return { ...parsed, ...memoryCustomLogos };
  } catch {
    return memoryCustomLogos;
  }
}

export function setCustomLogo(nameOrId: string, logoUrl: string) {
  if (!nameOrId) return;
  const key = nameOrId.trim();
  memoryCustomLogos[key] = logoUrl;
  memoryCustomLogos[key.toLowerCase()] = logoUrl;

  if (typeof window !== 'undefined') {
    try {
      const current = getCustomLogoMap();
      current[key] = logoUrl;
      current[key.toLowerCase()] = logoUrl;
      localStorage.setItem('alumni_custom_uni_logos', JSON.stringify(current));
      window.dispatchEvent(new CustomEvent('alumni-custom-logos-changed', { detail: { nameOrId: key, logoUrl } }));
    } catch (e) {
      console.warn('Failed to persist custom logo locally:', e);
    }
  }
}

export function removeCustomLogo(nameOrId: string) {
  if (!nameOrId) return;
  const key = nameOrId.trim();
  delete memoryCustomLogos[key];
  delete memoryCustomLogos[key.toLowerCase()];

  if (typeof window !== 'undefined') {
    try {
      const current = getCustomLogoMap();
      delete current[key];
      delete current[key.toLowerCase()];
      localStorage.setItem('alumni_custom_uni_logos', JSON.stringify(current));
      window.dispatchEvent(new CustomEvent('alumni-custom-logos-changed', { detail: { nameOrId: key } }));
    } catch (e) {
      console.warn('Failed to remove custom logo locally:', e);
    }
  }
}

export function getUniversityLogo(name: string, customLogoUrl?: string): string | undefined {
  // Older database records point at /logos/ files that were never added; use the bundled logo instead.
  if (customLogoUrl && customLogoUrl.trim() && !customLogoUrl.trim().startsWith('/logos/')) {
    return customLogoUrl.trim();
  }
  if (!name) return undefined;
  const trimmed = name.trim();
  const lower = trimmed.toLowerCase();

  // Check custom admin-updated logos first!
  const customMap = getCustomLogoMap();
  const custom = customMap[trimmed] || customMap[lower];
  if (custom && !custom.startsWith('/logos/') && !custom.startsWith('/du-logo')) return custom;

  // Direct match
  if (UNIVERSITY_LOGO_MAP[trimmed]) {
    return UNIVERSITY_LOGO_MAP[trimmed];
  }

  // Case-insensitive match
  for (const [key, val] of Object.entries(UNIVERSITY_LOGO_MAP)) {
    if (key.toLowerCase() === lower) {
      return val;
    }
  }

  // Common aliases
  if (lower === 'du' || lower.includes('dhaka university') || lower === 'university of dhaka') {
    return UNIVERSITY_LOGO_MAP['University of Dhaka'];
  }
  if (lower === 'buet' || lower.includes('bangladesh university of engineering')) {
    return UNIVERSITY_LOGO_MAP['Bangladesh University of Engineering & Technology'];
  }
  if (lower === 'ru' || lower.includes('rajshahi university')) {
    return UNIVERSITY_LOGO_MAP['University of Rajshahi'];
  }
  if (lower === 'ju' || lower.includes('jahangirnagar')) {
    return UNIVERSITY_LOGO_MAP['Jahangirnagar University'];
  }
  if (lower === 'cu' || lower.includes('chittagong university')) {
    return UNIVERSITY_LOGO_MAP['University of Chittagong'];
  }
  if (lower === 'sust' || lower.includes('shahjalal')) {
    return UNIVERSITY_LOGO_MAP['Shahjalal University of Science & Technology'];
  }
  if (lower === 'ku' || lower.includes('khulna university')) {
    return UNIVERSITY_LOGO_MAP['Khulna University'];
  }
  if (lower === 'nsu' || lower.includes('north south')) {
    return UNIVERSITY_LOGO_MAP['North South University'];
  }
  if (lower === 'bracu' || lower.includes('brac university')) {
    return UNIVERSITY_LOGO_MAP['BRAC University'];
  }
  if (lower === 'bup' || lower.includes('professionals')) {
    return UNIVERSITY_LOGO_MAP['Bangladesh University of Professionals'];
  }
  if (lower === 'bau' || lower.includes('bangladesh agricultural')) {
    return UNIVERSITY_LOGO_MAP['Bangladesh Agricultural University'];
  }
  if (lower === 'iut' || lower.includes('islamic university of technology')) {
    return UNIVERSITY_LOGO_MAP['Islamic University of Technology (IUT), Gazipur'];
  }
  if (lower === 'aiub') {
    return UNIVERSITY_LOGO_MAP['American International University-Bangladesh'];
  }
  if (lower === 'aust') {
    return UNIVERSITY_LOGO_MAP['Ahsanullah University of Science and Technology'];
  }
  if (lower === 'ewu') {
    return UNIVERSITY_LOGO_MAP['East West University'];
  }
  if (lower === 'uiu') {
    return UNIVERSITY_LOGO_MAP['United International University'];
  }
  if (lower === 'diu') {
    return UNIVERSITY_LOGO_MAP['Daffodil International University'];
  }

  return undefined;
}
