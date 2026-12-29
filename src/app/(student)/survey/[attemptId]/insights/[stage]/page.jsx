import { notFound, redirect } from 'next/navigation';
import { SurveyProblem } from '@/src/components/SurveyProblem';
import { loadForPage } from '@/src/server/assessment/page';
import { requireStudent } from '@/src/server/session';
import { StageInsightPage } from '../StageInsightPage';

const isStage = (stage) => /^[1-5]$/.test(stage);

/** Screen readers read the title aloud after each change of page. */
export async function generateMetadata({ params }) {
  const { stage } = await params;
  return { title: isStage(stage) ? `Stage ${stage} insights | Career Compass` : 'Stage insights | Career Compass' };
}

export default async function Page({ params }) {
  const { userId } = await requireStudent();
  const { attemptId, stage } = await params;
  if (!isStage(stage)) notFound();
  const { data, error } = await loadForPage((assessment) => assessment.readInsight({ userId, attemptId, stage: Number(stage) }), attemptId);
  if (error) return <SurveyProblem error={error} />;
  // A stage that is not completed, or that the survey left out, has nothing to show.
  if (!data.insight) redirect(data.inProgress ? `/survey/${attemptId}` : `/results/${attemptId}`);
  return <StageInsightPage attemptId={attemptId} {...data} />;
}
