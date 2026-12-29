# Maintainer guide

Details for people who change or operate Career Compass. Start with the [README](../README.md). This guide and the documents that it names are internal.

## How the application behaves

**Logo.** `branding/career-compass-logo-original.jpg` is the original. `public/assets/career-compass-logo.webp` is the same artwork with a transparent background, and `career-compass-symbol.webp` only its "C". The icons for tabs and phones (`favicon.ico`, `icon.png` and `apple-icon.png` in `src/app`) show this symbol. The letters are dark: do not recolour them, but put the logo on a light plate where the background is dark, as `BrandMark.jsx` does.

**The questions still have the status `draft`.** The test opens only with `ASSESSMENT_MODE=beta` (live site) or `demonstration` (development), and then every question is marked "Draft question". A result made with draft questions carries the label "Beta", or the full note "Beta — questions and results are not final", for students as well as for staff and Super Admins. Without this setting it is in student mode, which is closed.

**The beta.** On 30 December 2026 the Founder decided to open the test on the live site as a labelled beta, for everyone who registers, before the approvals exist. This is the owner's decision about a shorter process. It is no expert review, method sign-off, ethics approval, pilot or release authorisation, so the records in `src/v2/review` stay empty and student mode stays closed.

- **To open it**, set `ASSESSMENT_MODE=beta` and deploy. **To close it at once**, remove the variable and deploy: tests in progress stop too, and their answers stay saved.
- Before the first question everyone must confirm that this is a beta, that no expert has reviewed the questions and that the results are not career advice. The mark on a result is saved with it and stays after the beta.
- Unlike the demonstration, the beta does not open registration while the consent notice is a draft.

**Stage insights.** After each stage the student sees what the answers say so far: interests after stage 1, thinking and work style after stage 2, and provisional career directions from stage 3 on. They are worked out from the answers so far (`src/server/assessment/insight.js`). When the survey ends they are saved with its result, so both stay the same after the questions, the rules or the engine change. Neither holds any question text: the notes on the three closing questions, which repeat those questions, are written again from the saved answers whenever the result is opened, and are left out once the question bank has changed.

**Going back in a survey.** "Skip Question" saves at once and shows the next question. With "Previous" a student looks at earlier questions with the answers given, and can change them in the stage that is in progress. The engine then plays the survey again from there: every later answer whose question is still asked stays. If others would be lost, the student first sees which ones, and nothing is saved without agreement. The answers of a completed stage can be read but not changed, because the insight that the student has seen rests on them. After the end of a survey nothing changes any more; the database itself refuses it. The rules are in `changeAnswer` (`src/server/assessment/engine.js` and `assessment.js`).

**Which result counts.** The dashboard, staff and Super Admins see the newest *completed* survey. A survey is completed when the engine has no more questions, which is often before question 50. One in progress, expired, or ended early by the student with "Finish now" never replaces it. One ended early keeps its summary in the student's history and takes no feedback. Only at the closing questions, which count for no direction, "Finish now" skips the rest and the survey is completed.

**Time between surveys.** After a completed or early finished survey a student waits before starting the next one: 30 days, or the number that a Super Admin sets on `/admin` (0 to 365, for everyone at once). A survey that expired or was replaced because the questions changed can be started again at once, but does not end a wait. Results and stage insights stay open. A Super Admin can let one waiting student start one survey earlier, with a reason, and can revoke that until it is used. An unused exception expires when that waiting time ends, so it never shortens a later one. The rule is in `src/server/assessment/cooldown.js`, and only the server applies it, when a survey starts.

**To stop new surveys only**, set `ASSESSMENT_REGISTRATION=closed` and restart. Surveys in progress can still be continued and finished. This is not an emergency stop: if the engine's approvals are withdrawn, the engine also stops surveys in progress. Their answers stay saved.

The application uses the final wording of the V2 questions, `src/server/assessment/bank/v2-final-2026-12-24.json`. It is an exact copy of the question bank handover, so do not edit it. The original bank stays in `src/v2/content`, for the engine's own tests and demonstration. [docs/final-question-bank.md](final-question-bank.md) lists every wording change, the open question issues and the 34 questions that the engine never shows.

## Code

| Folder | Content |
|---|---|
| `src/app` | pages, and the API in `src/app/api` |
| `src/components`, `src/lib` | shared parts of the pages; `api-client.js` calls the API |
| `src/proxy.js` | runs before protected pages: finishes Google and GitHub logins and renews the login cookies |
| `src/server/auth.js`, `src/server/auth-actions.js` | the connection to Neon Auth, and the login actions a visitor may use |
| `src/server/access.js` | who the person is and what they may do; used by `session.js` (pages) and `api.js` (API) |
| `src/server/people` | colleges, staff, student profiles, consent and invitations |
| `src/server/assessment` | `engine.js` runs the engine, `store.js` saves, `insight.js` reads the stages, `assessment.js` connects them |

When you change engine **code**, raise `ENGINE_VERSION` in `src/server/assessment/engine.js`. Unfinished surveys from another version cannot continue, and the student is asked to start again.

The database code is in `src/server`, and its migrations are in `migrations`. It is separate from the engine in `src/v2`. The folder `drizzle` holds the migrations of the old database, which nothing uses now.

## Checks against the real Neon

These programs use the real Neon Auth and database on `dev`. They refuse any other branch, and the checks delete their invented accounts afterwards. Build the application first.

| Command | What it does | The application |
|---|---|---|
| `npm run test:e2e` | checks login, roles, colleges | must be running (`npm start`) |
| `npm run test:e2e:survey` | checks database, surveys, restarts | must not be running; the check starts it |
| `node tests/e2e/set-up-login.mjs github` (or `google`) | connects your own GitHub or Google app, and says what to enter there | not needed |
| `node tests/e2e/oauth.mjs github` (or `google`) | checks login, cancelling, linking and unlinking; a person logs in and follows its instructions | must be running |

If your Neon CLI uses another account by default, set `NEON_PROFILE` first.

**Known audit warnings:** `npm audit` reports four moderate warnings, all from `drizzle-kit`, a development tool. The latest stable version still has them. Do not run `npm audit fix --force`: it would install a much older `drizzle-kit`.

## Consent notice

A student must accept the consent notice before the first profile is saved. The text and its version are in `src/server/people/notices.js`. The current version, `2026-12-28`, was approved as written by the Founder of DevTrack Academy on 2026-12-28.

- **To change the text**, add a new version to `NOTICES` and set `TERMS_VERSION`. Never change or remove an earlier text: a saved version proves nothing without it. A test in `tests/app/consent.test.js` checks this.
- **After a change**, each student must accept the new version before starting another survey. A survey in progress can be finished, and results stay available.
- **What is saved:** one row in `student_consent` for each version a student accepted, with the server's time. The database refuses to change or delete these rows; they go only with the whole account. Every survey names the version it began with, and the database refuses a survey without that consent.
- **Student registration is open, because the current version is approved. It closes while the version begins with `draft-`**, except with `ASSESSMENT_MODE=demonstration`. Nobody can register, log in with Google or GitHub, or save a first profile. People with an invitation link can still register. After the privacy and legal approval, give the approved text a version without `draft-`. Do not remove `draft-` for any other reason.

## Accounts and roles

Neon Auth proves who someone is: passwords, email codes, sessions, Google and GitHub. Our own tables decide what that person may do. Never change the tables in the schema `neon_auth`.

| Role | How they get an account | What they can do |
|---|---|---|
| Student | log in with a code sent to their email, or with Google or GitHub, then complete the profile | own profile, surveys and results |
| Staff | invitation from a Super Admin | what the Super Admin allows, in one college: see students, approve them, see their results; never single answers |
| Super Admin | invitation from another Super Admin | everything on `/admin`: colleges, staff, other Super Admins, and the students and results of every college |

The first Super Admin: `node scripts/invite-super-admin.js <email> <full name>`. It prints a link once. Invitation emails are not sent automatically, so the person who invites passes the link on.

All Super Admins are equal. They invite, suspend, reinstate and remove each other on `/admin`, but the last active one always stays. This rule is in the application only: deleting a login in the Neon Console goes around it, and then the script is the way back. Somebody who is staff must be removed before they can be invited as a Super Admin. Students cannot change their role.

**Colleges.** Anyone who is 18 or older can register, at a college or not. Someone who ticks "I am not studying at a college" gives no study details, and only Super Admins see that person and the results. The role is still called "student". A student at a college types and chooses. First come the colleges that a Super Admin has added; the student then waits for that college's approval. The other suggestions come from `src/lib/institutions.js`, a fixed list of Indian institutions. Such a name is only noted in the profile, like one that the student typed: it is no college in DevTrack and gives nobody access. When a Super Admin adds one of these colleges, the search shows it once, as the college, and students who chose the name earlier are not moved into it. To change the list, edit the file; a test checks it for doubles.

A Super Admin can open the single answers of a student. The server first writes an entry in `audit_log` with the Super Admin, the student and the time, and shows nothing if that fails. All changes to people, colleges, invitations and the time between surveys are in the same log. The reason for an exception is not: it is kept beside the exception and is deleted with the account. It still says who did what after that person was removed. Only deleting the login clears it.

Everyone logs in at `/login`, and the server then opens the page for their role. Students get a code by email, or use Google or GitHub. The first login creates the account. An account is found by its confirmed email address, so all three open the same account.

**Students have no passwords.** Anyone can register someone else's email at Neon directly, with a password of their own. Neon refused such a password after the owner's first login with a code (29 December 2026, `npm run test:e2e`), but the application does not rely on that: `problemOf` in `access.js` opens an account that has a password, and is not staff, only after a login with a code on this site. This also applies to a removed staff member. Staff and Super Admins may use only email and password: `access.js` refuses every session that did not begin with a password login on this site, and every account that has a Google or GitHub login.

**How long a login lasts:** seven days, and Neon Auth starts them again when the login is used more than a day after the last start. Two kinds are short and never get longer: a login without "remember me" (24 hours; our login page does not offer it) and a session that a Neon administrator opens as someone else (one hour). Neon marks a short login only with a cookie, and the session functions of `@neon/auth` 0.10.0 leave that cookie out. So `askNeon` in `src/server/auth.js` asks Neon itself. After an update of `@neon/auth`, run `npm run test:e2e`, which checks both kinds.

GitHub works only with your own GitHub app. Google also works with Neon's shared one, but then a visitor who presses "Cancel" at Google ends on a page of Neon and must use the Back button. With your own Google app the visitor returns to `/login` with a clear message.

Phone numbers are only a profile field. They are not verified and cannot be used to log in. One number belongs to one account; the database refuses a second one. Because nobody checks the number, a student can enter a wrong one and so block its owner. The owner sees a message, and the other student must correct it.

## The standalone engine demonstration

The engine in `src/v2` also has its own small server and page, without accounts or a database. It uses the original draft questions. It is for engine work only and is not part of Career Compass.

### Two modes

| Mode | How to start it | What happens |
|---|---|---|
| Student mode (default) | no option | The page opens, but every session is refused. |
| Development demonstration | `--dev-demo` | Draft questions are shown, each marked as a draft. |

Student mode stays closed because no expert has reviewed the questions, no consent text exists and the release approvals are incomplete. The approval of the project owner is one of them and does not open it alone; see [docs/final-question-bank.md](final-question-bank.md#approval-by-the-project-owner). The approvals in the code are empty on purpose. **Do not fill them in to make a demonstration or a test work.**

The server can only be reached from the same computer.

### Install and start

Run these commands in the project folder:

```powershell
npm ci --ignore-scripts
node node_modules/vite/bin/vite.js build --config vite.v2.config.ts
node src/v2/cli/server.ts --dev-demo
```

Then open <http://127.0.0.1:4310/>. Press Ctrl+C to stop the server.

To see the closed student mode, start the server without `--dev-demo`. Use `--port 4400`, for example, to choose another port.

Sessions are kept in memory and end when the server stops. Use invented answers only.

### Check a change

```powershell
npm run typecheck
npm test
node tests/v2/web/browserJourney.mjs C:\path\to\a\screenshot-folder
```

The last command needs Microsoft Edge or Google Chrome and a finished build. It saves screenshots, so choose a folder outside the project.

Passing tests show that the software works as programmed. They do not show that the questions or the results are valid.

### Known limits

- `npm run assess:terminal` belongs to V1 and does not work here. `npm run dev` and `npm run build` are for Career Compass.
- Some comments in the code mention internal documents that are not part of this repository.
- `package.json` lists some packages that only V1 used.

### Main folders

| Folder | Content |
|---|---|
| `src/v2/cli/server.ts` | starts the server |
| `src/v2/server` | sessions, answers and results |
| `src/v2/web` | the web page |
| `src/v2/adaptive` | question selection and result rules |
| `src/v2/content` | draft questions, career definitions and mappings |
| `src/v2/review` | the checks that keep student mode closed |
| `tests/v2` | tests with invented sessions |
