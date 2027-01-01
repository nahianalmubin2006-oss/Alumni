import { getUniversityInfo } from '../data/universityInfo';

const SITE = 'AlumniSphere';
const TITLES: Record<string, string> = {
  universities: 'Universities of Bangladesh',
  department: 'Departments',
  alumni: 'Graduates',
  notableAlumni: 'Well-known graduates',
  analytics: 'Careers of graduates',
  network: 'Network and mentors',
  'my-batch': 'Your batch',
  community: 'Community',
  events: 'Alumni events and reunions',
  jobs: 'Jobs from alumni',
  questions: 'Questions and answers',
  memories: 'Campus memories',
  nearby: 'Graduates near you',
  messages: 'Messages',
  news: 'Campus news',
  newsDetail: 'News',
  account: 'Your account',
  terms: 'Terms and privacy',
  why: 'Why should I join?',
  creator: 'Who made this, and why',
  search: 'Search',
  notFound: 'Page not found',
};
const short = (name?: string) => (name && getUniversityInfo(name)?.short) || name;

/** The name in the browser tab and in a saved bookmark says which page it is. */
export function pageTitle(page: string, params: Record<string, string>): string {
  const specific =
    page === 'universityDetail' ? params.name && `${params.name}${short(params.name) === params.name ? '' : ` (${short(params.name)})`} alumni`
      : page === 'departmentUniversities' ? params.dept
        : page === 'departmentProfile' || page === 'departmentBatch' ? [params.dept, short(params.uni), page === 'departmentBatch' && params.batch].filter(Boolean).join(', ')
          : page === 'alumniProfile' ? params.name
            : page === 'search' && params.query ? `“${params.query}”` : '';
  const name = specific || TITLES[page];
  return name ? `${name} | ${SITE}` : `${SITE} | Alumni of every university in Bangladesh`;
}
