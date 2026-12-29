import { redirect } from 'next/navigation';
import { SurveyProblem } from '@/src/components/SurveyProblem';
import { loadForPage } from '@/src/server/assessment/page';
import { requireStudent } from '@/src/server/session';
import { TypeformQuestionnairePage } from './TypeformQuestionnairePage';

export const metadata = { title: 'Survey | Career Compass' };

export default async function Page({ params }) {
  const { userId } = await requireStudent();
  const { attemptId } = await params;
  const { data, error } = await loadForPage(async (assessment) => ({ session: await assessment.readAttempt({ userId, attemptId }), cooldownDays: await assessment.cooldownDays() }), attemptId);
  if (error) return <SurveyProblem error={error} />;
  const { session, cooldownDays } = data;
  if (session.state !== 'in_progress') redirect(`/results/${attemptId}`);
  return <TypeformQuestionnairePage attemptId={attemptId} initialSession={session} cooldownDays={cooldownDays} />;
}
