/**
 * Connects your own Google or GitHub app with Neon Auth, on the branch in .env.local (only "dev"):
 *
 *   node tests/e2e/set-up-login.mjs github        or: google
 *
 * It shows what to enter at Google or GitHub, asks for the client ID and the secret, tests both there, and saves them at
 * Neon. The secret is not shown while you type or paste it, and it is never printed or written to a file.
 */
import assert from 'node:assert/strict';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { close, isOwnApp, neonApi, SITE, toProvider } from './live.mjs';

const [provider] = process.argv.slice(2);
const BASE = process.env.NEON_AUTH_BASE_URL;
const callback = `${BASE}/callback/${provider}`;
const post = async (url, fields) => fetch(url, { method: 'POST', headers: { accept: 'application/json' }, body: new URLSearchParams(fields) });

const APPS = {
  github: {
    steps: `1. Open https://github.com/settings/applications/new  (GitHub > Settings > Developer settings > OAuth Apps)
2. Enter these values, and leave "Enable Device Flow" off:
     Application name            Career Compass (dev)
     Homepage URL                ${SITE}
     Authorization callback URL  ${callback}
3. Press "Register application", copy the Client ID, then press "Generate a new client secret".`,
    idProblem: (id) => (/^Iv/.test(id) ? 'This ID belongs to a "GitHub App". Please create an "OAuth App" with the address above.' : null),
    /** GitHub looks at the ID and secret before the code, so an invented code is enough to test them. */
    async problem(client_id, client_secret) {
      const reply = await post('https://github.com/login/oauth/access_token', { client_id, client_secret, code: 'test' });
      if (reply.status === 404) return 'GitHub does not know this client ID.';
      const { error } = await reply.json();
      if (error === 'incorrect_client_credentials') return 'The secret does not belong to this client ID.';
      return error === 'bad_verification_code' ? null : `GitHub answered "${error}".`;
    },
    page: 'github.com',
  },
  google: {
    steps: `1. Open https://console.cloud.google.com/auth/overview, choose or create a project, and press "Get started".
     App name                    Career Compass (dev)
     Audience                    External. Under "Test users", add each dummy Google account.
2. Open "Clients" > "Create client":
     Application type            Web application
     Authorized redirect URI     ${callback}
3. Press "Create", then copy the Client ID and the Client secret.`,
    idProblem: (id) => (id.endsWith('.apps.googleusercontent.com') ? null : 'A Google client ID ends with ".apps.googleusercontent.com".'),
    async problem(client_id, client_secret) {
      const ask = new URLSearchParams({ client_id, redirect_uri: callback, response_type: 'code', scope: 'openid email profile' });
      const page = await fetch(`https://accounts.google.com/o/oauth2/v2/auth?${ask}`, { redirect: 'manual' });
      if (/\/error/.test(page.headers.get('location') ?? '')) return 'Google does not know this client ID, or the redirect URI above is missing there. A change at Google can take a few minutes.';
      const { error } = await (await post('https://oauth2.googleapis.com/token', { client_id, client_secret, code: 'test', grant_type: 'authorization_code', redirect_uri: callback })).json();
      if (error === 'invalid_client') return 'The secret does not belong to this client ID.';
      return error === 'invalid_grant' ? null : `Google answered "${error}".`;
    },
    page: 'accounts.google.com',
  },
};
const app = Object.hasOwn(APPS, provider ?? '') ? APPS[provider] : null;

/** One terminal for both questions. While `hidden` is true it shows nothing of what is typed. */
let hidden = false;
const output = new Writable({ write(chunk, _, done) { if (!hidden) process.stdout.write(chunk); done(); } });
const terminal = app && createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY });
const lines = terminal?.[Symbol.asyncIterator]();
async function ask(question, secret) {
  terminal.setPrompt(question);
  terminal.prompt();
  hidden = secret;
  const { value = '' } = await lines.next();
  hidden = false;
  if (secret) process.stdout.write('\n');
  return value.trim();
}

/** Where a login goes now, as Neon Auth sees it. The running application is not needed. */
async function loginPage() {
  const reply = await fetch(`${BASE}/sign-in/social`, { method: 'POST', headers: { 'content-type': 'application/json', origin: SITE }, body: JSON.stringify({ provider, callbackURL: `${SITE}/dashboard` }) });
  return reply.ok ? (await toProvider((await reply.json()).url)).page : null;
}

async function setUp() {
  if (!app) return 'Usage: node tests/e2e/set-up-login.mjs github|google';
  console.log(`\n${app.steps}\n`);
  const id = await ask('Client ID: ', false);
  if (!id) return 'Nothing was entered. Nothing was changed.';
  const secret = app.idProblem(id) ? '' : await ask('Client secret (stays invisible): ', true);
  const problem = app.idProblem(id) ?? (secret ? await app.problem(id, secret) : 'No secret was entered.');
  if (problem) return `${problem} Nothing was changed.`;
  console.log('The client ID and secret are right.');

  const path = '/auth/oauth_providers';
  const { providers } = await neonApi('GET', path);
  const exists = providers.some((saved) => saved.id === provider);
  await neonApi(exists ? 'PATCH' : 'POST', exists ? `${path}/${provider}` : path, { ...(!exists && { id: provider }), client_id: id, client_secret: secret });

  // Neon needs a moment.
  for (let i = 0; i < 10; i++) {
    const page = await loginPage();
    if (page?.searchParams.get('client_id') === id) {
      assert.equal(page.hostname, app.page);
      assert(isOwnApp(page) && page.searchParams.get('redirect_uri') === callback, 'the login returns to another address');
      console.log(`Saved. The login on "dev" now uses your app.\n\nThe next step is a real login: node tests/e2e/oauth.mjs ${provider}`);
      return null;
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  return 'Neon saved the values, but the login does not use them yet. Please wait a minute and run this again.';
}

try {
  const problem = await setUp();
  if (problem) {
    console.error(problem);
    process.exitCode = 1;
  }
} catch (error) {
  // The message of a failed command could repeat what was sent.
  console.error(`This did not work (${error.code ?? error.name}). Is the Neon CLI signed in to the right account? See NEON_PROFILE in the README.`);
  process.exitCode = 1;
} finally {
  terminal?.close();
  await close();
}
