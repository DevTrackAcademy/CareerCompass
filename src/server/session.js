/**
 * Who is asking. Every protected page calls one of these itself (API routes use api.js): a layout alone is not enough, because
 * Next.js does not run it again when the visitor moves between pages, and proxy.js only saves a visitor a wasted page.
 */
import 'server-only';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { destinationOf, loadActor, problemOf } from './access.js';
import { getDb } from './db/client.js';
import { withRetry } from './db/retry.js';

async function getActor() {
  const requestHeaders = await headers();
  return withRetry(() => loadActor(getDb(), requestHeaders));
}

/** Someone with one of these roles and nothing that stops them. Another role gets "not found", which does not confirm that the page exists. */
async function requireRole(...roles) {
  const actor = (await getActor()) ?? redirect('/login');
  if (problemOf(actor)) redirect(destinationOf(actor));
  return roles.includes(actor.role) ? actor : notFound();
}

export const requireStudent = () => requireRole('student');
export const requireSuperAdmin = () => requireRole('super_admin');
export const requireStaff = () => requireRole('staff');

/** For the student profile form: signed in, email verified, and no profile yet. */
export async function requireNewStudent() {
  const actor = (await getActor()) ?? redirect('/login');
  return problemOf(actor) === 'PROFILE_INCOMPLETE' ? actor : redirect(destinationOf(actor));
}

/** For the page that explains why an account cannot be used. */
export async function requireBlockedUser() {
  const actor = (await getActor()) ?? redirect('/login');
  return destinationOf(actor) === '/account' ? { ...actor, problem: problemOf(actor) } : redirect(destinationOf(actor));
}

/** For the login and registration pages. */
export async function redirectSignedInUser() {
  const actor = await getActor();
  if (actor) redirect(destinationOf(actor));
}
