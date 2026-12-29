/** POST: a student's single answers in words, for a Super Admin. Not GET, because every opening is recorded. */
import { route } from '../../../../server/api.js';
import { getAssessment } from '../../../../server/assessment/assessment.js';

export const POST = route(async ({ userId, attemptId }) => ({ body: { answers: await getAssessment().readAnswersAsAdmin({ adminUserId: userId, attemptId }) } }), { roles: ['super_admin'], write: true });
