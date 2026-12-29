'use client';

import { MessagePage, messageButtonClass } from '@/src/components/MessagePage';

/** Shows no details: in production Next.js keeps them in the server log. */
export default function ErrorPage() {
  return (
    <MessagePage title="Something went wrong" text="We could not load this page. Please try again in a moment.">
      <button type="button" onClick={() => window.location.reload()} className={messageButtonClass}>
        Try again
      </button>
    </MessagePage>
  );
}
