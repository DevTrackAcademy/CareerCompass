import { SurveyProblem } from '@/src/components/SurveyProblem';
import { hasInsights, loadForPage } from '@/src/server/assessment/page';
import { requireStudent } from '@/src/server/session';
import { CareerDiscoveryResultsPage } from './CareerDiscoveryResultsPage';

export const metadata = { title: 'Results | Career Compass' };

export default async function Page({ params }) {
  const { userId } = await requireStudent();
  const { attemptId } = await params;
  const [{ data, error }, insights] = await Promise.all([
    loadForPage((assessment) => assessment.readResult({ userId, attemptId }), attemptId),
    hasInsights({ userId, attemptId }),
  ]);
  if (error) return <SurveyProblem error={error} />;
  return <CareerDiscoveryResultsPage attemptId={attemptId} result={data.result} takesFeedback={data.takesFeedback} hasInsights={insights} />;
}
