/** GET: the saved result of a finished attempt. */
import { route } from '../../../../../server/api.js';
import { getAssessment } from '../../../../../server/assessment/assessment.js';

export const GET = route(async ({ userId, attemptId }) => ({ body: (await getAssessment().readResult({ userId, attemptId })).result }));
