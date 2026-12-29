/** GET: can a survey be started, must this student wait, and is one in progress? POST: start one, or return the one in progress. */
import { route } from '../../../server/api.js';
import { getAssessment } from '../../../server/assessment/assessment.js';
import { parseStart } from '../../../server/assessment/requests.js';

export const GET = route(async ({ userId }) => ({
  body: { ...getAssessment().availability(), ...(await getAssessment().nextStart({ userId })), activeAttempt: await getAssessment().activeAttempt({ userId }) },
}));

export const POST = route(async ({ userId, input }) => {
  const { created, attemptId, session } = await getAssessment().startAttempt({ userId, input });
  return { status: created ? 201 : 200, body: { attemptId, session } };
}, { write: true, start: true, parse: parseStart });
