// Collects headlines into public/live-news.json before the site is published.
import { readFileSync, writeFileSync } from 'node:fs';
import { getHeadlines, type Headline } from '../newsFeed';

// The universities most readers come from, by short name. Others still appear through the general search.
const SHORT = ['DU', 'BUET', 'RU', 'CU', 'JU', 'BAU', 'SUST', 'KU', 'KUET', 'RUET', 'CUET', 'JnU', 'BUP', 'NSU', 'BracU', 'IUB', 'EWU', 'AIUB', 'UIU', 'AUST', 'DIU', 'ULAB', 'IIUC', 'NSTU'];
const info = Object.entries(JSON.parse(readFileSync('src/data/universityInfo.json', 'utf8')) as Record<string, { short: string }>);
const names = SHORT.flatMap((short) => info.find(([, value]) => value.short === short)?.[0] || []);
const found = [await getHeadlines('')];
for (const name of names) {
  await new Promise((resolve) => setTimeout(resolve, 1500));
  found.push(await getHeadlines(name));
}
const byTitle = new Map<string, Headline>();
for (const item of found.flatMap((result) => result.items)) {
  const key = item.title.toLowerCase();
  if (!byTitle.has(key) || (!byTitle.get(key)!.university && item.university)) byTitle.set(key, item);
}
const items = [...byTitle.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 300);
writeFileSync('public/live-news.json', JSON.stringify({ live: found.some((result) => result.live), items }));
console.log(`${items.length} headlines, ${found.filter((result) => result.live).length} of ${found.length} searches answered.`);
