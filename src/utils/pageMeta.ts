import universityInfo from '../data/universityInfo.json';
import { getUniversityInfo } from '../data/universityInfo';

const slugOf = (name: string) => name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Names by their address. "view" is an older address that is still in use. */
const BY_SLUG = new Map(Object.keys(universityInfo).map((name) => [slugOf(name), name]));
const SLUGS = new Map([...BY_SLUG].map(([slug, name]) => [name.toLowerCase(), slug]));

/** "/universities/university-of-dhaka", so that every university has a page search engines can list. */
export const universityPath = (name?: string): string => {
  const slug = SLUGS.get((name || '').trim().toLowerCase());
  return slug ? `/universities/${slug}` : '';
};
export const universityAt = (path: string): string | undefined => BY_SLUG.get(path.match(/^\/universities\/([^/]+)$/)?.[1] || '');

/** People decide for themselves whether they are found here, not on all of the internet. These stay out of search engines. */
const PRIVATE = new Set(['alumniProfile', 'account', 'my-batch', 'messages', 'memories', 'search', 'departmentBatch', 'notFound', 'admin-login', 'admin-dashboard']);
export const isListed = (page: string) => !PRIVATE.has(page);

const DESCRIPTIONS: Record<string, string> = {
  home: 'AlumniSphere brings together graduates of every university in Bangladesh. Find your batch, ask a mentor, and see where a degree can lead.',
  universities: 'All public and private universities of Bangladesh in one list, with their departments, graduates and campus news.',
  department: 'Every subject taught at universities in Bangladesh, where it is taught, and who graduated in it.',
  alumni: 'Find graduates of Bangladeshi universities by name, job, country or year, and see on a globe where they went.',
  notableAlumni: 'Well-known graduates of universities in Bangladesh: scientists, writers, athletes, founders and leaders.',
  analytics: 'Jobs, employers and countries that graduates of Bangladeshi universities reached.',
  network: 'Connect with graduates of your university in Bangladesh, and ask one of them to be your mentor.',
  community: 'Meet, ask, hire and remember: what graduates of universities in Bangladesh do for each other.',
  events: 'Reunions, talks and get-togethers of university alumni in Bangladesh and abroad.',
  jobs: 'Jobs and referrals shared by graduates of universities in Bangladesh.',
  questions: 'Questions about studying abroad, first jobs, BCS and research, answered by graduates from Bangladesh.',
  nearby: 'See which graduates of Bangladeshi universities live in your city.',
  news: 'Recent stories about universities in Bangladesh, their students and their graduates.',
  terms: 'How AlumniSphere works, what it keeps about you, and what others can see.',
  why: 'Old friends, people in your city, a mentor or a first job: what graduates, students and batch leaders in Bangladesh get from AlumniSphere.',
  creator: 'AlumniSphere is built by Nahian Al Mubin, a computer science student in Bangladesh who wants every graduate to find their people again.',
};

/** What a search engine shows under the name of a page. */
export function pageDescription(page: string, params: Record<string, string>): string {
  if (page === 'universityDetail' && params.name) {
    const info = getUniversityInfo(params.name);
    const short = info?.short && info.short !== params.name ? ` (${info.short})` : '';
    const facts = info ? ` Founded in ${info.established}, ${info.location}.` : '';
    return `Alumni of ${params.name}${short}: graduates, departments and campus news.${facts}`;
  }
  return DESCRIPTIONS[page] || DESCRIPTIONS.home;
}

/** Tells search engines and shared links which page this is. Runs on every change of page. */
export function describePage(page: string, params: Record<string, string>, path: string) {
  const tag = (selector: string, make: () => HTMLElement) => document.head.querySelector<HTMLElement>(selector) || document.head.appendChild(make());
  const meta = (name: string) => tag(`meta[name="${name}"]`, () => Object.assign(document.createElement('meta'), { name }));
  meta('description').setAttribute('content', pageDescription(page, params));
  meta('robots').setAttribute('content', isListed(page) ? 'index, follow' : 'noindex');
  tag('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' })).setAttribute('href', `https://alumnisphere-bd.web.app${path}`);
}
