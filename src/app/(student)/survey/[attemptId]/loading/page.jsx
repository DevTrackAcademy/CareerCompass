import { loadForPage } from '@/src/server/assessment/page';
import { requireStudent } from '@/src/server/session';
import { ResultsLoadingPage } from './ResultsLoadingPage';

export const metadata = { title: 'Preparing your report | Career Compass' };

export default async function Page({ params }) {
  await requireStudent();
  const { attemptId } = await params;
  // The page itself asks for the result, and that request checks the owner.
  await loadForPage(() => null, attemptId);
  return <ResultsLoadingPage attemptId={attemptId} />;
}
