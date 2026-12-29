/** Carries the email address from "forgot password" to "reset password", so that it is not in the page address. */
const KEY = 'dta-reset-email';

export function rememberResetEmail(email) {
  try {
    sessionStorage.setItem(KEY, email);
  } catch {
    // Storage can be blocked. The next page then asks for the email again.
  }
}

export function readResetEmail() {
  try {
    return sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}
