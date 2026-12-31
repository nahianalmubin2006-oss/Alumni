/**
 * Turns what someone typed into an ordinary web address, or '' when it is not one.
 * Adds https:// when it is missing, and refuses javascript: and similar links.
 */
export function webLink(value?: string | null): string {
  const text = (value || '').trim();
  if (!text) return '';
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text.replace(/^\/+/, '')}`);
    const ordinary = (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.');
    return ordinary && url.href.length <= 500 ? url.href : '';
  } catch {
    return '';
  }
}
