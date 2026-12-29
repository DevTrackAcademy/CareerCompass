<img src="branding/career-compass-logo-original.jpg" alt="Career Compass" width="280">

# Career Compass

**by DevTrack Academy**

Career Compass is a web application that helps students explore career directions in technology. A student answers an adaptive survey about interests, thinking style and work style, and receives an explained summary of the directions that fit those answers.

> **Status: in development. Not open to students.**
> The questions and result rules are provisional. No expert has reviewed them, and there is no evidence yet that the results are accurate. Do not use the results to advise anyone.

## Features

**Students**
- Adaptive survey with up to 50 questions in five stages. Answers are saved as they are given, so a survey can be continued later or on another device.
- Skip a question, go back, and change answers in the current stage.
- An insight after each stage, and a final summary that explains its reasons. It shows no score, percentage or ranking.
- Survey history, and feedback on completed surveys.

**Colleges and administration**
- Staff see and approve students of their own college, as far as their permissions allow.
- Super Admins manage colleges, staff, invitations and the waiting time between surveys.
- An audit log records administrative changes and every access to individual answers.

## Technology

| Area | Used |
|---|---|
| Application | Next.js 16 (App Router), React 19, Tailwind CSS 4 |
| Languages | JavaScript; TypeScript for the assessment engine |
| Database | PostgreSQL 18 on Neon, Drizzle ORM |
| Login | Neon Auth |
| Tests | Vitest, in-memory PostgreSQL (PGlite) |

## Architecture

```mermaid
flowchart LR
  browser["Browser"] --> app["Next.js<br/>pages and API routes"]
  app --> access["Access control<br/>roles, college, permissions"]
  access --> engine["Assessment engine<br/>server only"]
  access --> db[("Neon PostgreSQL")]
  engine --> db
  app --> auth["Neon Auth<br/>login and sessions"]
```

- The server makes every decision about access, questions and results. The browser receives one question at a time and never the question bank or the rules.
- The database stores answers and results, but no question texts.
- Database rules protect finished surveys and results from later changes.

| Folder | Content |
|---|---|
| `src/app`, `src/components`, `src/lib` | pages, API routes and shared interface code |
| `src/server` | login, access control, people, surveys and database access |
| `src/v2` | assessment engine (confidential) |
| `migrations` | database migrations |
| `tests` | automated tests |
| `docs` | [maintainer guide](docs/maintainer-guide.md) and reviewed internal documents |

## Accounts and roles

Neon Auth confirms who a person is. The application decides on every request what that person may do.

| Role | Gets an account by | Can |
|---|---|---|
| Student | a code sent to their email, Google or GitHub | use their own profile, surveys and results |
| Staff | invitation from a Super Admin | see and approve students and see results in one college, as permitted; never individual answers |
| Super Admin | invitation from another Super Admin | manage colleges, staff, students and settings |

Students have no passwords. Staff and Super Admins log in with email and password only.

## Local setup

You need Node.js 24 and a Neon project with a **development** branch.

1. Install the packages:
   ```
   npm ci --ignore-scripts
   ```
2. Turn on Neon Auth for the development branch. The migrations need it.
3. Copy `.env.example` to `.env.local` and fill it in. `ASSESSMENT_MODE=demonstration` opens student registration and the survey on your computer.
4. Create the tables:
   ```
   npm run db:migrate
   ```
5. Start the application and open <http://localhost:3000>:
   ```
   npm run dev
   ```
6. Create the first Super Admin. The command prints an invitation link once:
   ```
   node scripts/invite-super-admin.js <email> "<full name>"
   ```

### Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | pooled database connection for the application |
| `DATABASE_URL_UNPOOLED` | direct connection, used only by migrations |
| `NEON_AUTH_BASE_URL` | address of Neon Auth on the same branch |
| `NEON_AUTH_COOKIE_SECRET` | signs the login cookie; at least 32 random characters, different for each environment |
| `APP_URL` | address of the site |
| `ASSESSMENT_MODE` | `demonstration` opens the test with draft questions, for development only; `beta` opens it on the live site, marked as a beta; otherwise it stays closed |
| `ASSESSMENT_REGISTRATION` | `closed` stops new surveys |

Never commit real values. Neon Auth keeps the Google and GitHub credentials, so they are not variables here.

## Database migrations

| Command | What it does |
|---|---|
| `npm run db:generate` | writes a migration after a change in `src/server/db/schema` |
| `npm run db:check` | checks the migration files |
| `npm run db:migrate` | applies pending migrations to the database in `DATABASE_URL_UNPOOLED` |

Check which branch `.env.local` names before migrating. Never edit a migration that has been applied.

## Tests

| Command | What it does |
|---|---|
| `npm test` | all automated tests; needs no credentials |
| `npm run typecheck` | type check (`npm run lint` does the same) |
| `npm run build` | production build |
| `npm run test:e2e`, `npm run test:e2e:survey` | checks against the real Neon development branch; see the [maintainer guide](docs/maintainer-guide.md#checks-against-the-real-neon) |

The checks against Neon refuse any branch other than `dev`. If your Neon CLI uses several accounts, set `NEON_PROFILE` first.

## Hosting on AWS Amplify

Use the current AWS Amplify, not the older "Amplify Hosting", whose guide covers Next.js only up to version 15. `amplify.jsonc` holds the build settings.

1. Create a production branch in Neon, turn on Neon Auth for it, and add the address of the site to its trusted domains.
   In Neon Auth, email verification must use a **code**, not a link, and be sent at sign-up and at login. Sign-up must stay enabled. Turn off organizations, magic links, phone login and "Allow Localhost": the application does not use them.
2. Set `DATABASE_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET` and `APP_URL` in Amplify. `APP_URL` must be the exact public address, or every login and every change is refused. Leave `ASSESSMENT_MODE` empty, or set it to `beta` to open the labelled beta.
3. Apply the migrations to that Neon branch with `npm run db:migrate`, from a computer whose `.env.local` names it.
4. Deploy, then create the first Super Admin as in step 6 above.

One address gets at most three emails a minute, counted by each running copy of the application for itself. Login attempts have no limit. Add a rate limit in front of the application, for example with AWS WAF, before the site is public.

## Before students can use it

- Expert review of the questions, method sign-off, ethics approval and a pilot
- Production database, hosting, email sender, and Google and GitHub login with own credentials

Until then the test opens only as a labelled beta or in the development demonstration. Do not fill in approvals to get around this. Anyone who is 18 or older can already register, at a college or not: the Founder approved the consent notice on 2026-12-28.

## Privacy and responsible use

- Career Compass supports reflection. It is not a psychological test and must not decide admissions, grades, placements or employment.
- Students must confirm that they are 18 or older and accept the consent notice before they take part.
- Use invented people and answers for development and tests. Never copy real student data into a development database, an issue or a screenshot.

## Confidentiality and licence

This repository contains confidential assessment material and must stay private. Give access only to people who maintain the application. People who will review the questions must not have access, because they could see the rules behind them. Do not copy questions, rules or results of the engine into issues, public documents or outside tools.

No licence is granted. All rights reserved by DevTrack Academy.
