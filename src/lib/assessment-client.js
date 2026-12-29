/** Calls the assessment API from the browser. */
import { call } from './api-client.js';

const at = (attemptId, rest = '') => `/attempts/${encodeURIComponent(attemptId)}${rest}`;

export const startSurvey = (consentVersion) => call('POST', '/assessment', { acknowledged: true, ...(consentVersion && { consentVersion }) });
export const readSurvey = (attemptId) => call('GET', at(attemptId));
export const readAnswers = (attemptId) => call('GET', at(attemptId, '/answers'));
/** { session, earlier }: the same state, and the question at an earlier `position` with its answer. */
export const readEarlier = (attemptId, position) => call('GET', at(attemptId, `?position=${position}`));
export const sendAnswer = (attemptId, answer) => call('POST', at(attemptId, '/answers'), answer);
export const changeAnswer = (attemptId, answer) => call('PUT', at(attemptId, '/answers'), answer);
export const finishSurvey = (attemptId) => call('POST', at(attemptId, '/finish'), {});
export const readResult = (attemptId) => call('GET', at(attemptId, '/result'));
export const saveFeedback = (attemptId, feedback) => call('PUT', at(attemptId, '/feedback'), feedback);
