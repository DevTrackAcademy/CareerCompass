import { LocalDate } from './LocalDate';

/** Shown while a student has to wait. `waitUntil` and `remaining` come from the server (assessment.nextStart). */
export const NextSurveyDate = ({ waitUntil, remaining }) => (
  <>
    You can take your next DevTrack assessment on{' '}
    <strong>
      <LocalDate iso={waitUntil} format="long" />
    </strong>
    . Time left: {remaining}, until <LocalDate iso={waitUntil} format="time" /> on that day.
  </>
);
