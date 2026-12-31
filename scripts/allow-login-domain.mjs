// Adds DOMAIN to Firebase Authentication's authorized domains, keeping the ones already there.
import { readFileSync } from 'node:fs';

const { TOKEN, DOMAIN, IDENTITY_API = 'https://identitytoolkit.googleapis.com' } = process.env;
if (!TOKEN || !DOMAIN) throw new Error('TOKEN and DOMAIN are required.');
const { projectId } = JSON.parse(readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8'));
const url = `${IDENTITY_API}/admin/v2/projects/${projectId}/config`;

async function call(target, init = {}) {
  const response = await fetch(target, {
    ...init,
    headers: { Authorization: `Bearer ${TOKEN}`, 'x-goog-user-project': projectId, 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response.json();
}

const config = await call(url);
// An unexpected answer must stop here: sending a partial list would remove existing domains.
if (!Array.isArray(config.authorizedDomains)) throw new Error('Could not read the current login domains.');
const domains = config.authorizedDomains;
if (domains.includes(DOMAIN)) {
  console.log(`${DOMAIN} can already be used for sign-in.`);
} else {
  await call(`${url}?updateMask=authorizedDomains`, {
    method: 'PATCH',
    body: JSON.stringify({ authorizedDomains: [...domains, DOMAIN] }),
  });
  console.log(`${DOMAIN} can now be used for sign-in.`);
}
