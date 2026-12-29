/** A browser for tests: it calls the real route handlers and keeps the cookies that they set. */
import { ORIGIN } from './fake-neon-auth.js';

export function browser(cookies = '') {
  const jar = new Map(cookies.split('; ').filter(Boolean).map((pair) => [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)]));
  const cookie = () => [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
  return {
    cookie,
    headers: () => new Headers({ cookie: cookie() }),
    async send(handler, { method = 'POST', params = {}, body, headers } = {}) {
      const response = await handler(new Request(`${ORIGIN}/api/x`, {
        method,
        headers: { cookie: cookie(), origin: ORIGIN, ...(body !== undefined && { 'content-type': 'application/json' }), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      }), { params: Promise.resolve(params) });
      const set = response.headers.getSetCookie();
      for (const line of set) {
        const [, name, value] = /^([^=]+)=([^;]*)/.exec(line);
        if (value === '' || /max-age=0/i.test(line)) jar.delete(name);
        else jar.set(name, value);
      }
      const text = await response.text();
      return { status: response.status, text, body: text ? JSON.parse(text) : null, code: text ? JSON.parse(text).error?.code : undefined, set, headers: response.headers };
    },
  };
}
