import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const files = readdirSync('src/app', { recursive: true }).map((file) => file.replaceAll('\\', '/'));
const read = (file) => readFileSync(`src/app/${file}`, 'utf8');
const pages = files.filter((file) => /(^|\/)page\.jsx$/.test(file));
const routes = files.filter((file) => /(^|\/)route\.js$/.test(file));

// A new public page or route must be added here on purpose.
const PUBLIC_PAGES = ['page.jsx', 'forgot-password/page.jsx', 'reset-password/page.jsx', 'invite/page.jsx'];
const PUBLIC_ROUTES = ['api/auth/[action]/route.js', 'api/invitations/accept/route.js', 'api/invitations/open/route.js'];
const CHECKS = { '(student)': 'requireStudent', admin: 'requireSuperAdmin', staff: 'requireStaff', onboarding: 'requireNewStudent', account: 'requireBlockedUser', login: 'redirectSignedInUser', signup: 'redirectSignedInUser' };

describe('access checks', () => {
  it.each(pages)('%s', (file) => {
    const check = CHECKS[file.split('/')[0]];
    if (check) expect(read(file)).toContain(`await ${check}()`);
    else expect(PUBLIC_PAGES).toContain(file);
  });

  it.each(routes)('%s', (file) => {
    // route() checks the login, and with `write` also that the request comes from this site.
    const handlers = [...read(file).matchAll(/^export (?:const (\w+) = (route\()?|async function (\w+))/gm)];
    expect(handlers.length).toBeGreaterThan(0);
    for (const [, name, wrapped, named] of handlers) {
      expect(wrapped || (named === 'POST' && file === PUBLIC_ROUTES[0])).toBeTruthy();
      const code = named ? read(file) : read(file).split(`export const ${name} = `)[1].split('\nexport const ')[0];
      expect(code).toContain('route(');
      expect(code.includes('write: true')).toBe(name !== 'GET');
    }
    expect(read(file).includes('open: true')).toBe(PUBLIC_ROUTES.includes(file));
  });

  it('proxy.js covers every page that needs a login, and no other page', () => {
    const matcher = [...readFileSync('src/proxy.js', 'utf8').split('matcher:')[1].matchAll(/'(\/[^']*)\/:path\*'/g)].map(([, path]) => path);
    const isPublic = (file) => PUBLIC_PAGES.includes(file) || /^(login|signup)\//.test(file);
    const needed = new Set(pages.filter((file) => !isPublic(file)).map((file) => `/${file.replace('(student)/', '').split('/')[0]}`));
    expect(matcher.filter((path) => !path.startsWith('/api/')).sort()).toEqual([...needed].sort());
  });

  it('browser code does not import server code', () => {
    const client = [
      ...files.filter((file) => file.endsWith('.jsx')).map((file) => `src/app/${file}`),
      ...['components', 'lib'].flatMap((folder) => readdirSync(`src/${folder}`).map((file) => `src/${folder}/${file}`)),
    ].filter((file) => readFileSync(file, 'utf8').startsWith("'use client'"));
    expect(client.length).toBeGreaterThan(10);
    for (const file of client) expect(readFileSync(file, 'utf8')).not.toMatch(/from '[^']*\/(server|v2)\//);
  });
});
