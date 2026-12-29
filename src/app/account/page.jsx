import { AuthPage } from '@/src/components/AuthPage';
import { LogoutButton } from '@/src/components/LogoutButton';
import { requireBlockedUser } from '@/src/server/session';
import { ConfirmEmail } from './ConfirmEmail';
import { RemoveLogins } from './RemoveLogins';

export const metadata = { title: 'Your account | Career Compass' };

const REASONS = {
  EMAIL_NOT_VERIFIED: ['Confirm your email', 'Your email address is not confirmed yet. We can send you a code to confirm it.'],
  SUSPENDED: ['This account is suspended', 'You cannot use this account at the moment. Please contact DevTrack Academy or your college.'],
  COLLEGE_SUSPENDED: ['Your college is suspended', 'You cannot use the college pages at the moment. Please contact DevTrack Academy.'],
  CODE_ONLY: ['Use a code to log in', 'This account opens only with a code sent to your email. Please log out, then log in with a code.'],
  PASSWORD_ONLY: ['Use your password to log in', 'Staff and administrator accounts can only be used with an email and password. Please log out, then log in with your password.'],
};
const REMOVE_FIRST = 'Staff and administrator accounts can only be used with an email and password. Remove the other login to continue, then log in with your password.';

export default async function Page() {
  const { problem, email, otherLogins } = await requireBlockedUser();
  const [title, text] = REASONS[problem];
  const removable = problem === 'PASSWORD_ONLY' && otherLogins.length > 0;
  return (
    <AuthPage title={title} text={removable ? REMOVE_FIRST : text} action={<LogoutButton />}>
      {problem === 'EMAIL_NOT_VERIFIED' && <ConfirmEmail email={email} />}
      {removable && <RemoveLogins providers={otherLogins} />}
    </AuthPage>
  );
}
