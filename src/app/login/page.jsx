import { redirectSignedInUser } from '@/src/server/session';
import { LoginPage } from './LoginPage';

export const metadata = { title: 'Login | Career Compass' };

// Neon Auth adds the reason when a Google or GitHub login did not work. Its own text is never shown.
const REASONS = {
  account_not_linked: 'This email already has an account. Please log in with your email and password. If you do not know the password, choose "Forgot Password?".',
  email_not_found: 'We did not receive an email address with this login. Please create an account with your email instead.',
  state_mismatch: 'This login was started in another window, or a long time ago. Please try again.',
};
/** The visitor pressed "Cancel" at Google or GitHub. */
const CANCELLED = 'access_denied';
const OTHER_REASON = 'This login did not work. Please try again, or use your email and password.';

export default async function Page({ searchParams }) {
  await redirectSignedInUser();
  const { error } = await searchParams;
  const reason = typeof error === 'string' && Object.hasOwn(REASONS, error) ? REASONS[error] : OTHER_REASON;
  const cancelled = error === CANCELLED;
  return <LoginPage firstMessage={error === undefined || cancelled ? null : reason} cancelled={cancelled} />;
}
