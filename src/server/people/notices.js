/** The texts of the consent notice. SERVER ONLY. Used through consent.js. */

/**
 * Every notice that was ever shown. Never change or remove one: without its text, a saved version proves nothing. A new
 * text gets a new version. "draft-" means that it has no privacy and legal approval; see onboardingOpen in consent.js.
 */
export const NOTICES = {
  'draft-2026-12-27':
    'I am 18 or older. DevTrack Academy may store these details and my survey answers to show me career directions. If I choose a college from the list, it sees my name, email and study details to confirm that I study there. After that it can also see my phone number and my survey results, but never my single answers.',
  'draft-2026-12-28':
    'I am 18 or older. DevTrack Academy may store my profile details and survey answers to provide career recommendations. My college may access my profile details and survey results. Authorized DevTrack Academy administrators may access my survey results and, when necessary for platform administration or support, my individual answers. Each access to individual answers is recorded.',
  // The text of draft-2026-12-28, approved as written by the Founder of DevTrack Academy on 2026-12-28.
  '2026-12-28':
    'I am 18 or older. DevTrack Academy may store my profile details and survey answers to provide career recommendations. My college may access my profile details and survey results. Authorized DevTrack Academy administrators may access my survey results and, when necessary for platform administration or support, my individual answers. Each access to individual answers is recorded.',
};
/** The version that students accept now. */
export const TERMS_VERSION = '2026-12-28';
