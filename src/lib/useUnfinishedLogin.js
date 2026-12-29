'use client';

import { useEffect, useState } from 'react';
import { cameBackWithoutLogin } from './auth-client';

/**
 * True when the visitor went to Google or GitHub and is back without a login. `cancelled` is what the server knows already,
 * and `explained` says that the page shows another reason.
 */
export function useUnfinishedLogin({ cancelled = false, explained = false } = {}) {
  const [unfinished, setUnfinished] = useState(cancelled);
  useEffect(() => {
    if (cameBackWithoutLogin() && !explained) setUnfinished(true);
    // With the Back button, browsers can show the page exactly as it was left, with its buttons still waiting. A fresh
    // page works again, and goes on to the dashboard if the login did succeed.
    const refresh = (event) => event.persisted && window.location.reload();
    window.addEventListener('pageshow', refresh);
    return () => window.removeEventListener('pageshow', refresh);
  }, [explained]);
  return unfinished;
}
