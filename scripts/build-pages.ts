/**
 * Runs after the site is built. Search engines read a page before its program runs, and until now
 * every address gave them the same empty one. This writes a page with real words for each address,
 * with links between them, and the list of all pages (sitemap.xml). The program then takes over.
 */
import fs from 'node:fs';
import path from 'node:path';
import universityInfo from '../src/data/universityInfo.json';
import universityDepartments from '../src/data/universityDepartments.json';
import notable from '../src/data/notableAlumni.json';
import { RAW_DEPARTMENT_CATALOG } from '../src/data/initialData';
import { capital, degreeOf, facultiesOf, unitsOf } from '../src/data/faculties';
import { WHY } from '../src/data/why';
import { pageDescription, universityPath } from '../src/utils/pageMeta';
import { pageTitle } from '../src/utils/pageTitle';

const SITE = 'https://alumnisphere-bd.web.app';
const dist = path.resolve(process.argv[2] || 'dist');
const shell = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const link = (href: string, text: string) => `<a href="${escape(href)}">${escape(text)}</a>`;
const list = (items: string[]) => `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
const paragraph = (text?: string) => (text ? `<p>${escape(text)}</p>` : '');

const MENU = `<nav>${list([link('/', 'AlumniSphere'), link('/universities', 'Universities'), link('/department', 'Departments'), link('/alumni', 'Graduates'), link('/alumni/notable', 'Well-known graduates'), link('/community', 'Community'), link('/events', 'Events'), link('/jobs', 'Jobs'), link('/questions', 'Questions'), link('/network', 'Network and mentors'), link('/news', 'Campus news'), link('/analytics', 'Careers'), link('/why', 'Why join'), link('/creator', 'About')])}</nav>`;

/** Replaces one thing in the page, and stops the build if it is no longer there. */
function swap(html: string, find: RegExp, put: string): string {
  if (!find.test(html)) throw new Error(`index.html no longer contains ${find}`);
  return html.replace(find, () => put);
}

function write(address: string, page: string, params: Record<string, string>, body: string, extra = '', picture = '') {
  const title = escape(pageTitle(page, params));
  const description = escape(pageDescription(page, params));
  const isHome = address === '/';
  let html = swap(shell, /<title>[^<]*<\/title>/, `<title>${title}</title>`);
  html = swap(html, /<meta name="description"[^>]*>/, `<meta name="description" content="${description}" />`);
  if (!isHome) {
    html = swap(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${title}" />`);
    html = swap(html, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${description}" />`);
    html = swap(html, /<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${SITE}${address}" />`);
  }
  if (picture) {
    html = swap(html, /<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${picture}" />`);
    html = swap(html, /<meta property="og:image:alt"[^>]*>/, `<meta property="og:image:alt" content="${description}" />`);
  }
  // The home page also answers for addresses without a file of their own, so it does not name itself here.
  html = swap(html, /<\/head>/, `${isHome ? '' : `<link rel="canonical" href="${SITE}${address}" />`}${extra}</head>`);
  html = swap(html, /<div id="root"><\/div>/, `<div id="root">${MENU}<main>${body}</main></div>`);
  const file = path.join(dist, address, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

const universities = Object.entries(universityInfo as Record<string, { short: string; established: string; location: string; summary?: string; wikipedia?: string; website?: string }>);
const departmentsOf = universityDepartments as unknown as Record<string, { departments: Array<[string, string]> }>;
const people = notable as unknown as Array<{ name: string; about: string; universities: string[] }>;
const news: Array<{ title: string; url: string; source: string }> = JSON.parse(fs.readFileSync(path.join(dist, 'live-news.json'), 'utf8')).items || [];

const about = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': `${SITE}/#website`, name: 'AlumniSphere', alternateName: ['Alumni Sphere', 'AlumniSphere Bangladesh'], url: `${SITE}/`, publisher: { '@id': `${SITE}/#organization` } },
    { '@type': 'Organization', '@id': `${SITE}/#organization`, name: 'AlumniSphere', url: `${SITE}/`, logo: `${SITE}/icon-512.png`, description: pageDescription('home', {}) },
  ],
});

write('/', 'home', {}, `<h1>Wherever life took you, your campus is here.</h1>${paragraph(pageDescription('home', {}))}<h2>Universities</h2>${list(universities.slice(0, 40).map(([name]) => link(universityPath(name), name)))}`, `<script type="application/ld+json">${about}</script>`);
write('/universities', 'universities', {}, `<h1>Universities of Bangladesh</h1>${paragraph(pageDescription('universities', {}))}${list(universities.map(([name, info]) => `${link(universityPath(name), name)} ${escape(`${info.short}, ${info.location}`)}`))}`);
write('/department', 'department', {}, `<h1>Departments</h1>${paragraph(pageDescription('department', {}))}${list(RAW_DEPARTMENT_CATALOG.map((d) => escape(d.name)))}`);
write('/alumni', 'alumni', {}, `<h1>Graduates</h1>${paragraph(pageDescription('alumni', {}))}`);
write('/alumni/notable', 'notableAlumni', {}, `<h1>Well-known graduates</h1>${paragraph(pageDescription('notableAlumni', {}))}${list(people.slice(0, 100).map((p) => escape(`${p.name}: ${p.about}. ${p.universities.join(', ')}`)))}`);
write('/analytics', 'analytics', {}, `<h1>Where graduates end up</h1>${paragraph(pageDescription('analytics', {}))}`);
write('/network', 'network', {}, `<h1>Ask someone who has been there</h1>${paragraph(pageDescription('network', {}))}`);
write('/news', 'news', {}, `<h1>Campus news</h1>${paragraph(pageDescription('news', {}))}${list(news.slice(0, 30).map((item) => `${link(item.url, item.title)} ${escape(item.source)}`))}`);
for (const [page, title] of [['community', 'You left campus. Its people are still here.'], ['events', 'Meet again'], ['jobs', 'Open a door for someone'], ['questions', 'Ask someone who knows'], ['nearby', 'Graduates near you']]) {
  write(`/${page}`, page, {}, `<h1>${escape(title)}</h1>${paragraph(pageDescription(page, {}))}`);
}
write('/creator', 'creator', {}, `<h1>Hi, I am Nahian.</h1>${paragraph(pageDescription('creator', {}))}`);
const why = WHY.en;
write('/why', 'why', {}, `<h1>${escape(why.title)}</h1>${paragraph(why.intro)}${Object.values(why.readers).map((reader) => `<h2>${escape(reader.heading)}</h2>${list(reader.reasons.map((reason) => `<b>${escape(reason.title)}</b> ${escape(reason.text)}`))}`).join('')}<h2>${escape(why.doubts.title)}</h2>${why.doubts.list.map(([question, answer]) => `<h3>${escape(question)}</h3>${paragraph(answer)}`).join('')}`, '', `${SITE}/share-why.jpg`);
write('/terms', 'terms', {}, `<h1>Terms and privacy</h1>${paragraph(pageDescription('terms', {}))}`);

for (const [name, info] of universities) {
  const departments = departmentsOf[name]?.departments || facultiesOf(name).map((faculty): [string, string] => [degreeOf(name, faculty) ? `${faculty}: ${degreeOf(name, faculty)}` : faculty, '']);
  const graduates = people.filter((p) => p.universities.includes(name)).slice(0, 12);
  write(universityPath(name), 'universityDetail', { name }, [
    `<h1>${escape(name)}</h1>`,
    paragraph(pageDescription('universityDetail', { name })),
    paragraph(info.summary),
    info.summary && info.wikipedia ? `<p>${link(info.wikipedia, 'From Wikipedia')}</p>` : '',
    info.website ? `<p>${link(info.website, 'Official website')}</p>` : '',
    departments.length ? `<h2>${capital(unitsOf(name))}</h2>${list(departments.map(([department]) => escape(department)))}` : '',
    graduates.length ? `<h2>They studied here</h2>${list(graduates.map((p) => escape(`${p.name}: ${p.about}`)))}` : '',
  ].join(''));
}

const addresses = ['/', '/universities', '/department', '/alumni', '/alumni/notable', '/analytics', '/network', '/community', '/events', '/jobs', '/questions', '/nearby', '/news', '/why', '/creator', '/terms', ...universities.map(([name]) => universityPath(name))];
fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${addresses.map((address) => `  <url><loc>${SITE}${address}</loc></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`Wrote ${addresses.length} pages for search engines.`);
