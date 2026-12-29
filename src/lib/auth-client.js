/** Calls the login routes from the browser. Each function returns null when it worked, or { code, message }. */
import { call } from './api-client.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const invalid = (message) => ({ code: 'INVALID', message });

const checkEmail = (email) => (EMAIL_PATTERN.test(email.trim()) ? null : invalid('Please enter a valid email address.'));
const checkCode = (code) => (/^\d{6}$/.test(code.trim()) ? null : invalid('Please enter the 6-digit code from the email.'));
const checkNewPassword = (password) => {
  if (password.length < 8) return invalid('Password must be at least 8 characters long.');
  return password.length > 128 ? invalid('Password must be 128 characters or fewer.') : null;
};
const post = async (action, body) => (await call('POST', `/auth/${action}`, body)).error ?? null;

export const logIn = async ({ email, password }) =>
  checkEmail(email) ?? (password ? null : invalid('Please enter your password.')) ?? post('sign-in', { email, password });

/** For students: a code by email, and the login with it. Both also work for an email that has no account yet. */
export const sendLoginCode = async ({ email }) => checkEmail(email) ?? post('send-login-code', { email });
export const logInWithCode = async ({ email, code }) => checkCode(code) ?? post('sign-in-code', { email, code: code.trim() });

/** For invited people. `token` is the secret of the invitation. */
export const register = async ({ name, email, password, token }) =>
  (name.trim().length >= 2 ? null : invalid('Please enter your full name.')) ?? checkEmail(email) ?? checkNewPassword(password) ?? post('sign-up', { name, email, password, ...(token && { token }) });

export const sendCode = ({ email }) => post('send-code', { email });
export const verifyEmail = async ({ email, code }) => checkCode(code) ?? post('verify-email', { email, code: code.trim() });

export const requestReset = async ({ email }) => checkEmail(email) ?? post('request-reset', { email });
export const resetPassword = async ({ email, code, password }) =>
  checkEmail(email) ?? checkCode(code) ?? checkNewPassword(password) ?? post('reset-password', { email, code: code.trim(), password });

// The time when this tab left for Google or GitHub. A visitor who cancels there does not always come back with a reason.
const LEFT = 'devtrack.left-for-login';
const LEFT_COUNTS_MS = 10 * 60_000;
/** Asks and forgets, so the answer is given once. */
export function cameBackWithoutLogin() {
  try {
    const left = Number(sessionStorage.getItem(LEFT));
    sessionStorage.removeItem(LEFT);
    return Date.now() - left < LEFT_COUNTS_MS;
  } catch {
    return false; // The browser can block its storage. Then the page shows no message.
  }
}

/** Leaves the site for Google or GitHub. */
export async function logInWith(provider) {
  const { data, error } = await call('POST', '/auth/social', { provider });
  if (error) return error;
  try {
    sessionStorage.setItem(LEFT, String(Date.now()));
  } catch {
    // See above.
  }
  window.location.assign(data.url);
  // The page stays for a moment. Afterwards the visitor may have come back with the browser's Back button.
  return new Promise((resolve) => setTimeout(resolve, 5000, null));
}

/** Both end a login, so the next login page must not speak of an unfinished one. */
async function leaveAccount(action) {
  cameBackWithoutLogin();
  return (await post(action, {}))?.message ?? null;
}
/** Removes Google and GitHub from the account and ends its sessions. */
export const removeLogins = () => leaveAccount('remove-logins');
export const logOut = () => leaveAccount('sign-out');
