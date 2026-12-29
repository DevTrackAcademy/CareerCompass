/** Calls our own API from the browser. The server checks everything again. */
const TIMEOUT_MS = 25_000;
const OFFLINE = 'We could not reach the server. Check your connection and try again.';
const ACCOUNT_CODES = ['PROFILE_INCOMPLETE', 'ACCOUNT_BLOCKED'];

/** Returns { data }, or { error: { code, message } }. It never throws. */
export async function call(method, path, body) {
  let response;
  let data;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body && { 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    data = await response.json();
  } catch {
    return { error: { code: 'OFFLINE', message: OFFLINE } };
  }
  if (response.ok) return { data };
  // The login has ended. The answers so far are saved, so a full page load loses nothing.
  if (response.status === 401) window.location.replace('/login');
  // The dashboard sends the visitor on to the page that explains it.
  if (ACCOUNT_CODES.includes(data?.error?.code)) window.location.replace('/dashboard');
  return { error: data?.error?.message ? data.error : { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } };
}
