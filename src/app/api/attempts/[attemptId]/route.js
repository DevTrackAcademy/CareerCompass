/** GET: the current state of an attempt, with its next question. With `?position=` it is { session, earlier }: also a question answered earlier. */
import { route } from '../../../../server/api.js';
import { getAssessment } from '../../../../server/assessment/assessment.js';
import { parsePosition } from '../../../../server/assessment/requests.js';
import { ServiceError } from '../../../../v2/server/assessmentService.ts';

export const GET = route(async ({ userId, attemptId, request }) => {
  const asked = new URL(request.url).searchParams.get('position');
  if (asked === null) return { body: await getAssessment().readAttempt({ userId, attemptId }) };
  const position = parsePosition(asked);
  if (position === undefined) throw new ServiceError('INVALID_REQUEST', 'The request was not understood.');
  return { body: await getAssessment().readEarlier({ userId, attemptId, position }) };
});
