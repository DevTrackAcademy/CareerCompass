import Link from 'next/link';
import { MessagePage, messageButtonClass } from './MessagePage';

const TITLES = {
  SESSION_EXPIRED: 'This test has expired',
  VERSION_CHANGED: 'This test cannot continue',
  RELEASE_BLOCKED: 'The Career Compass Test is not open yet',
  REGISTRATION_CLOSED: 'New tests are closed',
  RESULT_NOT_READY: 'Your results are not ready yet',
  SURVEY_NOT_COMPLETED: 'Feedback is only for completed tests',
  INSIGHTS_GONE: 'These insights cannot be shown any more',
};
const START_AGAIN = ['SESSION_EXPIRED', 'VERSION_CHANGED'];

/** Why a survey cannot be shown, with a way on. `error` comes from the server. */
export function SurveyProblem({ error }) {
  const startAgain = START_AGAIN.includes(error.code);
  return (
    <MessagePage title={TITLES[error.code] ?? 'We could not open this test'} text={error.message}>
      <Link href={startAgain ? '/survey/intro' : '/dashboard'} className={messageButtonClass}>
        {startAgain ? 'Start again' : 'Back to dashboard'}
      </Link>
    </MessagePage>
  );
}
