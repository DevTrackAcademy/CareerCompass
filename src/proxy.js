/**
 * Runs before a protected page. It finishes a Google or GitHub login, renews the login cookies, and sends a visitor who
 * is not logged in to /login. It decides nothing else: each page and API route checks the person itself (session.js, api.js).
 */
import { createNeonAuth } from '@neon/auth/next/server';
import { NextRequest, NextResponse } from 'next/server.js';
import { authConfig, renewSession, withoutSession } from './server/auth.js';
import { isTemporary } from './server/db/retry.js';

let sdk;
/** Google and GitHub return with a code in the address, which Neon's SDK exchanges for a session. */
function finishLogin(request) {
  // Created on the first use, so a build needs no secrets.
  if (!sdk) {
    const { baseUrl, secret } = authConfig();
    sdk = createNeonAuth({ baseUrl, cookies: { secret } }).middleware({ loginUrl: '/login' });
  }
  // It never sees an existing session, because it would make a short one last seven days (see askNeon in auth.js).
  return sdk(new NextRequest(request.url, { headers: withoutSession(request.headers) }));
}

export async function proxy(request) {
  const { pathname, searchParams } = request.nextUrl;
  if (searchParams.has('neon_auth_session_verifier')) return finishLogin(request);
  let session;
  try {
    session = await renewSession(request.headers);
  } catch (error) {
    // Neon Auth cannot be reached. The page asks once more and then shows the problem.
    if (isTemporary(error)) return NextResponse.next();
    throw error;
  }
  const { signedIn, headers, cookies } = session;
  let response;
  if (signedIn || pathname.startsWith('/api/')) response = NextResponse.next({ request: { headers } });
  else {
    const login = request.nextUrl.clone();
    login.pathname = '/login';
    response = NextResponse.redirect(login);
  }
  for (const cookie of cookies) response.headers.append('set-cookie', cookie);
  return response;
}

// Next.js reads this list during the build, so it must be written out. tests/app/routes.test.js compares it with the pages.
export const config = {
  matcher: [
    '/dashboard/:path*', '/survey/:path*', '/results/:path*', '/feedback/:path*', '/complete/:path*', '/history/:path*', '/profile/:path*',
    '/onboarding/:path*', '/account/:path*', '/admin/:path*', '/staff/:path*',
    // Only to renew the cookies during a long survey. These answer "not logged in" themselves.
    '/api/assessment/:path*', '/api/attempts/:path*',
  ],
};
