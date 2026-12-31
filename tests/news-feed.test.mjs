import test from 'node:test';
import assert from 'node:assert/strict';
import { getHeadlines, parseNewsFeed } from '../newsFeed.ts';

const rss = (items) => `<rss><channel><title>Feed</title>${items}</channel></rss>`;
const item = (title, date, source = 'Daily &amp; Star') =>
  `<item><title>${title} - ${source}</title><link>https://example.com/${encodeURIComponent(title)}</link><pubDate>${date}</pubDate><source url="https://example.com">${source}</source></item>`;

test('headlines are decoded, de-duplicated and sorted newest first', () => {
  const items = parseNewsFeed(
    rss(item('Old', 'Tue, 01 Dec 2026 08:00:00 GMT') + item('BUET &amp; DU meet', 'Thu, 17 Dec 2026 08:00:00 GMT') + item('Old', 'Tue, 01 Dec 2026 08:00:00 GMT'))
  );
  assert.deepEqual(items.map((i) => i.title), ['BUET & DU meet', 'Old']);
  assert.equal(items[0].source, 'Daily & Star');
});

test('items without a web link are dropped', () => {
  assert.deepEqual(parseNewsFeed(rss('<item><title>x</title><link>javascript:alert(1)</link></item>')), []);
});

test('the live feed is cached, and saved stories are used when it is down', async (t) => {
  let calls = 0;
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async () => {
    calls += 1;
    return new Response(rss(item('Reunion', 'Thu, 17 Dec 2026 08:00:00 GMT')));
  });
  assert.equal((await getHeadlines('Khulna University')).live, true);
  assert.equal((await getHeadlines('Khulna University')).items[0].university, 'Khulna University');
  assert.equal(calls, 1);

  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }));
  const fallback = await getHeadlines('University of Dhaka');
  assert.equal(fallback.live, false);
  assert.ok(fallback.items.every((i) => i.university === 'University of Dhaka' && i.url.startsWith('https://')));
});
