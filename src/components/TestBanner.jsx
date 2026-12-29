/** The warning beside every result that comes from the draft questions (ASSESSMENT_MODE=demonstration). */
const TEST_WARNING = 'Test version — questions and results are not final';

const colors = 'bg-light-milestone dark:bg-dark-milestone text-light-on-milestone dark:text-dark-on-milestone';

/** Beside the results themselves, also in student mode later: a result keeps saying that it came from draft questions. */
export function TestNote({ children }) {
  return (
    <p role="note" className={`px-3 py-2 rounded-lg border-2 border-light-outline dark:border-dark-outline font-body text-body-sm ${colors}`}>
      <strong className="font-title">{TEST_WARNING}.</strong> {children}
    </p>
  );
}

export const TestChip = () => (
  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border border-light-outline font-label text-label-sm whitespace-nowrap ${colors}`}>Test version</span>
);
