import { loadForPage } from '@/src/server/assessment/page';
import { requireStudent } from '@/src/server/session';
import { SurveyHistoryPage } from './SurveyHistoryPage';

export const metadata = { title: 'Survey history | Career Compass' };

export default async function Page() {
  const { userId } = await requireStudent();
  const { data } = await loadForPage(async (assessment) => {
    const [attempts, next] = await Promise.all([assessment.listAttempts({ userId }), assessment.nextStart({ userId })]);
    return { attempts, next };
  });
  return <SurveyHistoryPage {...data} />;
}
