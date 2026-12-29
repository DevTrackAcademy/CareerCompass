/** For pages that show an attempt. */
import 'server-only';
import { notFound } from 'next/navigation';
import { ServiceError } from '../../v2/server/assessmentService.ts';
import { isId } from '../api.js';
import { withRetry } from '../db/retry.js';
import { getAssessment } from './assessment.js';

/**
 * Runs `read(assessment)` and returns { data }, or { error } for SurveyProblem. An unknown attempt and another
 * student's attempt both give "not found". Any other fault goes to error.jsx.
 */
export async function loadForPage(read, attemptId) {
  if (attemptId !== undefined && !isId(attemptId)) notFound();
  try {
    return { data: await withRetry(() => read(getAssessment())) };
  } catch (error) {
    if (!(error instanceof ServiceError)) throw error;
    if (error.code === 'SESSION_NOT_FOUND') notFound();
    return { error: { code: error.code, message: error.message } };
  }
}

/** Whether a stage insight of this finished survey can be opened. Its result stays readable when none can, for example after the questions have changed. */
export async function hasInsights({ userId, attemptId }) {
  const { data } = await loadForPage((assessment) => assessment.readInsight({ userId, attemptId }), attemptId);
  return data?.stages.some(({ status }) => status === 'completed') ?? false;
}
