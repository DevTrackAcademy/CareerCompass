'use client';

import { useRef, useState } from 'react';

/**
 * Runs a login action once at a time, then opens `destination` with a full page load, so that nothing from the
 * previous visitor stays in memory. `pending` stays true until that page has loaded. `action` returns null when it
 * worked, an error message, or false to stay on the page without a message.
 */
export function useAuthAction(action, destination, firstMessage = null) {
  const running = useRef(false);
  const [pending, setPending] = useState(false);
  // `count` lets the page replay its error animation.
  const [error, setError] = useState({ message: firstMessage, count: 0 });

  const run = async (values) => {
    if (running.current) return;
    running.current = true;
    setPending(true);
    const message = await action(values);
    if (message === null) {
      window.location.replace(destination);
      return;
    }
    running.current = false;
    setPending(false);
    if (message) setError(({ count }) => ({ message, count: count + 1 }));
  };

  const clearError = () => setError((current) => (current.message ? { ...current, message: null } : current));
  return { run, pending, error, clearError };
}
