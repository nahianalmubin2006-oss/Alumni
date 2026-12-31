import seed from './src/data/newsSeed.json' with { type: 'json' };

export interface Headline {
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  university?: string;
}

const FEED_URL = 'https://news.google.com/rss/search';
const CACHE_MS = 30 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;
const cache = new Map<string, { until: number; items: Headline[]; live: boolean }>();
const pending = new Map<string, Promise<{ items: Headline[]; live: boolean }>>();

const decode = (text: string) =>
  text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();

/** Reads the items of a Google News RSS document. */
export function parseNewsFeed(xml: string): Headline[] {
  const seen = new Set<string>();
  const items: Headline[] = [];
  for (const [, block] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const field = (tag: string) => decode(block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`))?.[1] || '');
    const source = field('source');
    const suffix = ` - ${source}`;
    const rawTitle = field('title');
    const title = source && rawTitle.endsWith(suffix) ? rawTitle.slice(0, -suffix.length) : rawTitle;
    const url = field('link');
    const date = new Date(field('pubDate'));
    if (!title || !/^https?:\/\//.test(url) || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    items.push({ title, url, source, publishedAt: Number.isNaN(date.getTime()) ? '' : date.toISOString() });
  }
  return items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

/** Recent headlines about one university, or about Bangladeshi universities in general. */
export async function getHeadlines(university = ''): Promise<{ items: Headline[]; live: boolean }> {
  const cached = cache.get(university);
  if (cached && cached.until > Date.now()) return cached;
  const running = pending.get(university);
  if (running) return running;

  const request = (async () => {
    try {
      const topic = university ? `"${university.replace(/ \(.*?\)|, Bangladesh$/g, '')}"` : 'Bangladesh university (students OR alumni OR research OR campus)';
      const params = new URLSearchParams({ q: `${topic} when:60d`, hl: 'en-BD', gl: 'BD', ceid: 'BD:en' });
      const response = await fetch(`${FEED_URL}?${params}`, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error(`News feed answered ${response.status}`);
      const items = parseNewsFeed(await response.text()).slice(0, 40);
      const result = { items: university ? items.map((item) => ({ ...item, university })) : items, live: true };
      cache.set(university, { ...result, until: Date.now() + CACHE_MS });
      return result;
    } catch (error) {
      console.warn('News feed unavailable:', error instanceof Error ? error.message : error);
      const items = (seed as Headline[]).filter((item) => !university || item.university === university);
      const result = cached ? { items: cached.items, live: cached.live } : { items, live: false };
      cache.set(university, { ...result, until: Date.now() + RETRY_MS });
      return result;
    } finally {
      pending.delete(university);
    }
  })();
  pending.set(university, request);
  return request;
}
