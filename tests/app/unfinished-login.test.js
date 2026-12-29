/** What the browser remembers when a visitor leaves for Google or GitHub, so that coming back without a login gets a clear message. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cameBackWithoutLogin, logInWith, logOut, removeLogins } from '../../src/lib/auth-client.js';

let assign;
let reply;
beforeEach(() => {
  vi.useFakeTimers();
  const saved = new Map();
  vi.stubGlobal('sessionStorage', { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: (key) => saved.delete(key) });
  assign = vi.fn();
  vi.stubGlobal('window', { location: { assign } });
  reply = { url: 'https://accounts.google.com/' };
  vi.stubGlobal('fetch', async () => Response.json(reply, { status: reply.error ? 400 : 200 }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
async function leave() {
  const leaving = logInWith('google');
  await vi.advanceTimersByTimeAsync(5000);
  return leaving;
}

it('says once that the login was not finished', async () => {
  expect(cameBackWithoutLogin()).toBe(false);
  expect(await leave()).toBeNull();
  expect(assign).toHaveBeenCalledWith('https://accounts.google.com/');
  expect(cameBackWithoutLogin()).toBe(true);
  expect(cameBackWithoutLogin()).toBe(false);
});

it.each([['a logout', logOut], ['removing the other logins', removeLogins]])('says nothing after %s, because that login was finished', async (_, action) => {
  await leave();
  await action();
  expect(cameBackWithoutLogin()).toBe(false);
});

it('says nothing much later, or when the visitor never left', async () => {
  await leave();
  vi.advanceTimersByTime(10 * 60_000);
  expect(cameBackWithoutLogin()).toBe(false);
  reply = { error: { code: 'LOGIN_REFUSED', message: 'Not available yet.' } };
  expect(await logInWith('github')).toEqual(reply.error);
  expect(cameBackWithoutLogin()).toBe(false);
});

it('the login still works when the browser blocks its storage', async () => {
  const blocked = () => { throw new Error('blocked'); };
  vi.stubGlobal('sessionStorage', { getItem: blocked, setItem: blocked, removeItem: blocked });
  expect(await leave()).toBeNull();
  expect(assign).toHaveBeenCalledOnce();
  expect(cameBackWithoutLogin()).toBe(false);
});
