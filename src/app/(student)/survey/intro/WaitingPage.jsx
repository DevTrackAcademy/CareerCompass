import Link from 'next/link';
import { textLinkClass } from '@/src/components/AuthForm';
import { MessagePage, messageButtonClass } from '@/src/components/MessagePage';
import { NextSurveyDate } from '@/src/components/NextSurveyDate';

const linkClass = `py-1 ${textLinkClass}`;

/** Instead of the introduction while the student has to wait. `attemptId` is the last finished survey, which stays open to read. */
export const WaitingPage = ({ attemptId, hasInsights, waitUntil, remaining }) => (
  <MessagePage title="Your next survey" text={<NextSurveyDate waitUntil={waitUntil} remaining={remaining} />}>
    <p className="font-body text-body-md text-light-on-surface-muted dark:text-dark-on-surface-muted max-w-prose">Until then your {hasInsights ? 'results and stage insights stay' : 'results stay'} open.</p>
    <div className="flex flex-wrap items-center gap-gutter-md">
      <Link href={`/results/${attemptId}`} className={messageButtonClass}>
        See my results
      </Link>
      {hasInsights && (
        <Link href={`/survey/${attemptId}/insights`} className={linkClass}>
          Stage insights
        </Link>
      )}
      <Link href="/dashboard" className={linkClass}>
        Back to dashboard
      </Link>
    </div>
  </MessagePage>
);
