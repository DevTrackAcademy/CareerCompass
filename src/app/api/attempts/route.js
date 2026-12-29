/** GET: the student's own attempts, newest first. */
import { route } from '../../../server/api.js';
import { getAssessment } from '../../../server/assessment/assessment.js';

export const GET = route(async ({ userId }) => ({ body: { attempts: await getAssessment().listAttempts({ userId }) } }));
