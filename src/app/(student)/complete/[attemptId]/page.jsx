import { SurveyProblem } from '@/src/components/SurveyProblem';
import { loadForPage } from '@/src/server/assessment/page';
import { requireStudent } from '@/src/server/session';
import { JourneyCompletePage } from './JourneyCompletePage';

export const metadata = { title: 'Next steps | Career Compass' };

export default async function Page({ params }) {
  const { userId } = await requireStudent();
  const { attemptId } = await params;
  const { data, error } = await loadForPage((assessment) => assessment.readResult({ userId, attemptId }), attemptId);
  if (error) return <SurveyProblem error={error} />;
  return <JourneyCompletePage attemptId={attemptId} result={data.result} feedback={data.feedback} />;
}
