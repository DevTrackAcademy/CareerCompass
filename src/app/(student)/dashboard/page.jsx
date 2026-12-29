import { latestCompleted, latestFinished } from '@/src/lib/result';
import { hasInsights, loadForPage } from '@/src/server/assessment/page';
import { requireStudent } from '@/src/server/session';
import { StudentDashboardPage } from './StudentDashboardPage';

export const metadata = { title: 'Dashboard | Career Compass' };

export default async function Page() {
  // Only the name and email go to the browser, not the whole user record.
  const { userId, name, email } = await requireStudent();
  const { data } = await loadForPage(async (assessment) => {
    const [active, attempts, next] = await Promise.all([assessment.activeAttempt({ userId }), assessment.listAttempts({ userId }), assessment.nextStart({ userId })]);
    const { maxQuestions, registrationOpen } = assessment.availability();
    const stoppedEarly = attempts.some(({ status }) => status === 'stopped_early');
    // While a student waits there is nothing to begin, so a survey that ended early takes that place if there is no other.
    const latest = latestCompleted(attempts) ?? (next.waitUntil ? latestFinished(attempts) : null);
    return { active, latest, stoppedEarly, next, maxQuestions, registrationOpen };
  });
  const insights = data.next.waitUntil && data.latest ? await hasInsights({ userId, attemptId: data.latest.attemptId }) : false;
  return <StudentDashboardPage name={name} email={email} hasInsights={insights} {...data} />;
}
