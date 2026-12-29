/** POST: "Finish now". It ends the survey early, or skips the closing questions. The engine still decides what the answers can support. */
import { route } from '../../../../../server/api.js';
import { getAssessment } from '../../../../../server/assessment/assessment.js';
import { parseNothing } from '../../../../../server/assessment/requests.js';

export const POST = route(async ({ userId, attemptId }) => ({ body: await getAssessment().finishAttempt({ userId, attemptId }) }), { write: true, parse: parseNothing });
