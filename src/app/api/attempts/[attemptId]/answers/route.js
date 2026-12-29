/** GET: the student's own answers so far, in words. POST: answer, skip or "not tried yet". PUT: change an earlier answer. */
import { route } from '../../../../../server/api.js';
import { getAssessment } from '../../../../../server/assessment/assessment.js';
import { parseAnswer, parseChange } from '../../../../../server/assessment/requests.js';

export const GET = route(async ({ userId, attemptId }) => ({ body: { answers: await getAssessment().readAnswers({ userId, attemptId }) } }));

export const POST = route(async ({ userId, attemptId, input }) => ({
  body: await getAssessment().submitAnswer({ userId, attemptId, request: input }),
}), { write: true, parse: parseAnswer });

export const PUT = route(async ({ userId, attemptId, input }) => ({
  body: await getAssessment().changeAnswer({ userId, attemptId, request: input }),
}), { write: true, parse: parseChange });
