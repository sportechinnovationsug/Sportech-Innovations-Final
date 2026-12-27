// Watches the live site and tells the owner when something is wrong (task 10.6a).
// Run by .github/workflows/site-watch.yml. GitHub emails the owner because every alert
// names and is assigned to the owner's account. The repository is public, so alerts hold
// only plain descriptions and a count: no error texts, addresses of pages, or people.
import { pathToFileURL } from 'node:url';

export const LABEL = 'site-alert';
const MARK = /<!-- problems:([a-z,]*) -->/;

const TEXT = {
  website: 'The website is not opening.',
  server: 'The website opens, but its server part is not answering, so payments and username sign-in may fail.',
  database: 'The database is not answering, so courses, products and podcasts cannot load.',
  signin: 'The sign-in service is not answering, so people cannot sign in.',
  errors: 'Visitors met errors in the last 2 hours.',
  test: 'This is only a test. Nothing is wrong with the site.',
};

/** Looks at the site once. Returns the problems found, e.g. ['database']. */
export async function lookOnce(site, fetcher = fetch) {
  const get = (url) => fetcher(url, { signal: AbortSignal.timeout(20_000), headers: { 'User-Agent': 'sportech-site-watch' } });
  const problems = [];
  let recentErrors = 0;
  try {
    const page = await get(`${site}/`);
    const html = page.ok ? await page.text() : '';
    const script = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/)?.[1];
    const js = script ? await get(new URL(script, `${site}/`).href) : null;
    if (!html.includes('id="root"') || !js?.ok || !/javascript/.test(js.headers.get('content-type') || '')) problems.push('website');
  } catch {
    problems.push('website');
  }
  try {
    const res = await get(`${site}/api/status`);
    const status = res.ok ? await res.json() : null;
    if (!status || typeof status.database !== 'boolean') {
      if (!problems.includes('website')) problems.push('server');
    } else {
      if (!status.database) problems.push('database');
      if (!status.signIn) problems.push('signin');
      recentErrors = Number(status.recentErrors) || 0;
      if (recentErrors > 0) problems.push('errors');
    }
  } catch {
    if (!problems.includes('website')) problems.push('server');
  }
  return { problems, recentErrors };
}

/** Looks up to 3 times, so a short hiccup or a release in progress is not reported. */
export async function look(site, { fetcher = fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let result = await lookOnce(site, fetcher);
  for (let i = 0; i < 2 && result.problems.some((p) => p !== 'errors'); i++) {
    await wait(45_000);
    result = await lookOnce(site, fetcher);
  }
  return result;
}

const describe = (problems, recentErrors) =>
  problems.map((p) => `- ${TEXT[p]}${p === 'errors' ? ` Number of errors: ${recentErrors}${recentErrors >= 50 ? ' or more' : ''}.` : ''}`).join('\n');

/** Opens, updates or closes the alert. One alert stays open per problem period. */
export async function report({ problems, recentErrors }, { api, owner, site }) {
  const list = await api('GET', `/issues?state=open&labels=${LABEL}&per_page=20`);
  const open = list.find((i) => !i.pull_request && i.user?.login === 'github-actions[bot]');
  if (problems.length === 0) {
    if (!open) return 'all well';
    await api('POST', `/issues/${open.number}/comments`, { body: `@${owner} The site is working normally again. No action is needed.` });
    await api('PATCH', `/issues/${open.number}`, { state: 'closed' });
    return 'closed';
  }
  if (!open) {
    await api('POST', '/issues', {
      title: problems[0] === 'test' ? 'Test alert: nothing is wrong' : 'Alert: the Sportech website needs attention',
      labels: [LABEL],
      assignees: [owner],
      body:
        `@${owner}\n\n${describe(problems, recentErrors)}\n\nWebsite: ${site}\n\n` +
        `**What to do:** open the website on your phone. Error details are in Admin → Error reports. ` +
        `If it is not working, tell Claude "the site alert was sent".\n\nThis alert closes by itself when the problem is over.\n\n` +
        `<!-- problems:${problems.join(',')} -->`,
    });
    return 'opened';
  }
  const known = (open.body?.match(MARK)?.[1] || '').split(',').filter(Boolean);
  const added = problems.filter((p) => !known.includes(p));
  if (added.length === 0) return 'already reported';
  await api('POST', `/issues/${open.number}/comments`, { body: `@${owner} There is a new problem:\n\n${describe(added, recentErrors)}` });
  await api('PATCH', `/issues/${open.number}`, { body: open.body.replace(MARK, `<!-- problems:${[...known, ...added].join(',')} -->`) });
  return 'updated';
}

async function main() {
  const { SITE_URL: site, MODE: mode, GH_TOKEN: token, GITHUB_REPOSITORY: repo, GITHUB_REPOSITORY_OWNER: owner } = process.env;
  const api = async (method, path, body) => {
    const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`GitHub answered ${res.status} to ${method} ${path}`);
    return res.json();
  };
  if (mode === 'test') {
    console.log('Test alert:', await report({ problems: ['test'], recentErrors: 0 }, { api, owner, site }));
    return;
  }
  const result = mode === 'preview' ? await lookOnce(site) : await look(site);
  console.log('Found:', JSON.stringify(result));
  if (mode === 'preview') return; // on a pull request: look only, never send an alert
  console.log('Alert:', await report(result, { api, owner, site }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
