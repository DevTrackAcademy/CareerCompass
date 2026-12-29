import { AuthPage } from '@/src/components/AuthPage';
import { LogoutButton } from '@/src/components/LogoutButton';
import { StudentDetailsForm } from '@/src/components/StudentDetailsForm';
import { getDb } from '@/src/server/db/client';
import { withRetry } from '@/src/server/db/retry';
import { currentNotice, ONBOARDING_CLOSED, onboardingOpen } from '@/src/server/people/consent';
import { hasOpenInvitation, listActiveColleges, readProfile } from '@/src/server/people/people';
import { requireNewStudent } from '@/src/server/session';

export const metadata = { title: 'Complete your profile | Career Compass' };

export default async function Page() {
  const { userId, role, name, email } = await requireNewStudent();
  const [invited, colleges, profile] = await withRetry(() => Promise.all([role ? false : hasOpenInvitation(getDb(), email), listActiveColleges(getDb()), readProfile(getDb(), userId)]));
  if (invited) {
    return <AuthPage title="You have an invitation" text="Please open the link in your invitation to finish your account. If the link no longer works, ask for a new one." action={<LogoutButton />} />;
  }
  if (!onboardingOpen()) return <AuthPage title="Not open yet" text={ONBOARDING_CLOSED} action={<LogoutButton />} />;
  return (
    <AuthPage wide title="Complete your profile" text="A few details before your first Career Compass Test. You can change them later in your profile." action={<LogoutButton />}>
      <StudentDetailsForm name={name} email={email} profile={profile} colleges={colleges} notice={currentNotice()} destination="/dashboard" />
    </AuthPage>
  );
}
