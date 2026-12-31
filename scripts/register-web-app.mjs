// Prints the website's public Firebase settings, registering the website in the project first if needed.
const [projectId] = process.argv.slice(2);
const { TOKEN, FIREBASE_API = 'https://firebase.googleapis.com', POLL_MS = '3000' } = process.env;
const base = `${FIREBASE_API}/v1beta1/projects/${projectId}/webApps`;

async function call(url, init = {}) {
  const response = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${TOKEN}`, 'x-goog-user-project': projectId, 'Content-Type': 'application/json' },
  });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  return response.json();
}

const findApp = async () => (await call(base)).apps?.[0];

let app = await findApp();
if (!app) {
  await call(base, { method: 'POST', body: JSON.stringify({ displayName: 'AlumniSphere' }) });
  for (let attempt = 0; !app && attempt < 20; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, Number(POLL_MS)));
    app = await findApp();
  }
  if (!app) throw new Error('The website was not registered in time. Run the script again.');
}

const { appId, apiKey, authDomain, storageBucket, messagingSenderId } = await call(`${base}/${app.appId}/config`);
console.log(
  JSON.stringify(
    { projectId, appId, apiKey, authDomain, firestoreDatabaseId: '(default)', storageBucket: storageBucket ?? '', messagingSenderId },
    null,
    2
  )
);
