import { getDb } from '@/src/server/db/client';
import { withRetry } from '@/src/server/db/retry';
import { listActiveColleges, readProfile } from '@/src/server/people/people';
import { requireStudent } from '@/src/server/session';
import { StudentProfilePage } from './StudentProfilePage';

export const metadata = { title: 'Profile | Career Compass' };

export default async function Page() {
  const { userId, name, email } = await requireStudent();
  const [profile, colleges] = await withRetry(() => Promise.all([readProfile(getDb(), userId), listActiveColleges(getDb())]));
  // Loaded again after a change of college, so the form starts from the saved values.
  return <StudentProfilePage key={profile.collegeId} name={name} email={email} profile={profile} colleges={colleges} />;
}
