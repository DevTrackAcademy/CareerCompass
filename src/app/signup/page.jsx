import Link from 'next/link';
import { textLinkClass } from '@/src/components/AuthForm';
import { AuthPage } from '@/src/components/AuthPage';
import { ONBOARDING_CLOSED, onboardingOpen } from '@/src/server/people/consent';
import { redirectSignedInUser } from '@/src/server/session';
import { SignUpPage } from './SignUpPage';

export const metadata = { title: 'Create an account | Career Compass' };

export default async function Page() {
  await redirectSignedInUser();
  if (onboardingOpen()) return <SignUpPage />;
  return (
    <AuthPage title="Not open yet" text={ONBOARDING_CLOSED}>
      <Link href="/login" className={textLinkClass}>
        Go to login
      </Link>
    </AuthPage>
  );
}
