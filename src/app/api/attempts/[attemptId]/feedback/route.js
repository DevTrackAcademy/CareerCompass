/** PUT: save feedback on the result of a completed survey, replacing any earlier feedback. */
import { route } from '../../../../../server/api.js';
import { getAssessment } from '../../../../../server/assessment/assessment.js';
import { parseFeedback } from '../../../../../server/assessment/requests.js';

export const PUT = route(async ({ userId, attemptId, input }) => ({ body: await getAssessment().saveFeedback({ userId, attemptId, input }) }), { write: true, parse: parseFeedback });
