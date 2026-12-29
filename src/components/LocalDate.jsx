'use client';

import { useSyncExternalStore } from 'react';

const FORMATS = {
  // Dec 28, 2026
  short: ['en-US', { month: 'short', day: '2-digit', year: 'numeric' }],
  // 28 December 2026
  long: ['en-GB', { day: 'numeric', month: 'long', year: 'numeric' }],
  // 7:42 PM
  time: ['en-US', { hour: 'numeric', minute: '2-digit' }],
};
const never = () => () => {};

/** A date in the visitor's time zone. The server does not know the zone, so it writes the UTC date first. */
export function LocalDate({ iso, format = 'short' }) {
  const [locale, options] = FORMATS[format];
  return useSyncExternalStore(
    never,
    () => new Date(iso).toLocaleString(locale, options),
    () => new Date(iso).toLocaleString(locale, { ...options, timeZone: 'UTC' }),
  );
}
