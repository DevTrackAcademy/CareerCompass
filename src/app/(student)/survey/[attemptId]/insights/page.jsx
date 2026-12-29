import { redirect } from 'next/navigation';
import { SurveyProblem } from '@/src/components/SurveyProblem';
import { loadForPage } from '@/src/server/assessment/page';
import { requireStudent } from '@/src/server/session';

export const metadata = { title: 'Stage insights | Career Compass' };

/** Opens the insight of the last completed stage. */
export default async function Page({ params }) {
  const { userId } = await requireStudent();
  const { attemptId } = await params;
  const { data, error } = await loadForPage((assessment) => assessment.readInsight({ userId, attemptId }), attemptId);
  if (error) return <SurveyProblem error={error} />;
  const last = data.stages.findLast(({ status }) => status === 'completed');
  if (last) redirect(`/survey/${attemptId}/insights/${last.stage}`);
  redirect(data.inProgress ? `/survey/${attemptId}` : `/results/${attemptId}`);
}
