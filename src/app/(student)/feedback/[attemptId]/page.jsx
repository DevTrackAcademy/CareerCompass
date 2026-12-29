import { SurveyProblem } from '@/src/components/SurveyProblem';
import { loadForPage } from '@/src/server/assessment/page';
import { requireStudent } from '@/src/server/session';
import { RecommendationFeedbackPage } from './RecommendationFeedbackPage';

export const metadata = { title: 'Feedback | Career Compass' };

export default async function Page({ params }) {
  const { userId } = await requireStudent();
  const { attemptId } = await params;
  const { data, error } = await loadForPage((assessment) => assessment.readForFeedback({ userId, attemptId }), attemptId);
  if (error) return <SurveyProblem error={error} />;
  return <RecommendationFeedbackPage attemptId={attemptId} result={data.result} saved={data.feedback} />;
}
