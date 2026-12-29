import { redirect } from 'next/navigation';
import { SurveyProblem } from '@/src/components/SurveyProblem';
import { latestFinished } from '@/src/lib/result';
import { hasInsights, loadForPage } from '@/src/server/assessment/page';
import { getDb } from '@/src/server/db/client';
import { withRetry } from '@/src/server/db/retry';
import { currentNotice, hasConsent } from '@/src/server/people/consent';
import { requireStudent } from '@/src/server/session';
import { ConsentPage } from './ConsentPage';
import { SurveyIntroPage } from './SurveyIntroPage';
import { WaitingPage } from './WaitingPage';

export const metadata = { title: 'Survey introduction | Career Compass' };

export default async function Page() {
  const { userId } = await requireStudent();
  const { data } = await loadForPage(async (assessment) => {
    const [active, next, cooldownDays] = await Promise.all([assessment.activeAttempt({ userId }), assessment.nextStart({ userId }), assessment.cooldownDays()]);
    const attempts = next.waitUntil ? await assessment.listAttempts({ userId }) : [];
    return { ...assessment.availability(), active, next, cooldownDays, latest: latestFinished(attempts) };
  });
  // A student has one survey at a time, and can continue it while new ones are closed.
  if (data.active) redirect(`/survey/${data.active.attemptId}`);
  if (!data.registrationOpen) return <SurveyProblem error={{ code: data.available ? 'REGISTRATION_CLOSED' : 'RELEASE_BLOCKED', message: data.message }} />;
  if (data.next.waitUntil) {
    const { attemptId } = data.latest;
    return <WaitingPage attemptId={attemptId} hasInsights={await hasInsights({ userId, attemptId })} {...data.next} />;
  }
  if (!(await withRetry(() => hasConsent(getDb(), userId)))) return <ConsentPage notice={currentNotice()} />;
  return <SurveyIntroPage consent={data.consent} cooldownDays={data.cooldownDays} />;
}
