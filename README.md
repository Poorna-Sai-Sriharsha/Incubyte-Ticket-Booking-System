# Event Ticket Booking System

A full-stack box office: admins publish events, people book seats, cancel before the show starts and
see their history. Built for the Incubyte TDD kata.

The commit history is not a clean red → green loop everywhere. Many backend behaviours have a failing
test commit before the green code commit. The frontend screens and their tests arrived in one commit.
The cancellation code was written before its test commit, the authentication tests arrived in the
same commit as the code, and the single-toast fix has no test. There is one `refactor:` commit
(`d665d27`) but no separate refactor phase. The
[traceability file](docs/requirements-traceability.md) lists these deviations, and the history was not
rewritten to hide them.

- **Backend:** Node.js, TypeScript (strict), Express 5, MongoDB + Mongoose, Zod, JWT, bcrypt.
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query.
- **Tests:** Vitest, Supertest, `mongodb-memory-server` (replica set), React Testing Library, MSW.

## What it does

- Register and log in. Registration always creates a normal user; admins come from a seed script.
- Admins create, edit, delete events and add seats.
- Everyone signed in can list upcoming events, search and filter them, and book tickets.
- Seats are reserved atomically, so parallel bookings cannot oversell.
- A booking stores a snapshot of the event and the price at the time of booking. My Bookings
  shows the live event details while the event exists, and the snapshot after the event is deleted.
- A booking is cancellable once, by its owner, before the event starts. Cancel returns the seats.
- Deleting an event with confirmed bookings is refused. Cancelled history survives deletion.

## Architecture

```text
backend/src
  config/        validated environment (the app refuses to start with a bad config)
  modules/
    auth/        routes, controller, service, repository, model, schema, token, password, seed
    events/      routes, controller, service, repository, model, schema, presenter
    bookings/    routes, controller, service, repository, model, schema, presenter
  middleware/    authenticate, requireAdmin, validate, errorHandler, rateLimit
  shared/        errors, clock, money, regex, transaction
  app.ts         builds the app from injected dependencies
  server.ts      connects to MongoDB and listens
  seed-admin.ts  CLI seed for the first admin
backend/tests    unit (fake repositories, fixed clock) and integration (real MongoDB engine)
frontend/src     api, auth, features (events, bookings, admin), components, pages
scripts/         verify-e2e.mjs (real API + real MongoDB + SPA)
docs/            e2e verification, test report, screenshots
prompts/         your exported AI sessions
```

Routes wire, controllers translate HTTP, services hold the rules, repositories talk to MongoDB.
Services depend on interfaces, and a `Clock` is injected so "upcoming", "not started" and
`canCancel` are testable without waiting. The API is stateless, so it can scale horizontally.
Queues, caching and microservices are deliberately absent (see trade-offs).

### Money and dates

- Money is stored as integer paise and converted to rupees at the API boundary.
- Dates are ISO 8601 with a timezone, stored in UTC. `startsAt > now` means "upcoming" and
  "not started".

## API

Every success body is wrapped in `data`. Lists add `meta.total` and, when page or limit is sent,
`meta.page` and `meta.limit`. Every error uses one shape:

```json
{ "error": { "code": "INSUFFICIENT_SEATS", "message": "Only 3 seats are left", "details": [] } }
```

| Method and path | Access | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/auth/register` | Public | 201 `data: User` | 400, 409 `EMAIL_TAKEN`, 429 |
| `POST /api/auth/login` | Public | 200 `data: { token, user }` | 400, 401, 429 |
| `POST /api/events` | Admin | 201 `data: Event` | 400, 401, 403, 409 `DUPLICATE_EVENT_CODE` |
| `GET /api/events` | User | 200 `data: Event[]`, soonest first | 400, 401 |
| `GET /api/events/search` | User | 200 `data: Event[]` | 400, 401 |
| `PUT /api/events/:id` | Admin | 200 `data: Event` | 400, 401, 403, 404, 409 |
| `DELETE /api/events/:id` | Admin | 204, empty body | 400, 401, 403, 404, 409 `EVENT_HAS_BOOKINGS` |
| `POST /api/events/:id/book` | User | 201 `data: Booking` | 400, 401, 404, 409 |
| `POST /api/events/:id/add-seats` | Admin | 200 `data: Event` | 400, 401, 403, 404, 409 `SEAT_LIMIT_EXCEEDED` |
| `GET /api/bookings/me` | User | 200 `data: Booking[]`, newest first | 401 |
| `POST /api/bookings/:id/cancel` | Owner | 200 `data: Booking` | 400, 401, 403, 404, 409 |

Search parameters: `name`, `venue`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice`,
`page`, `limit`. All are optional and combinable, ranges are inclusive, text matching is partial and
case-insensitive. Reversed ranges are rejected. Malformed ids return 400.

## Setup and run

Requirements: Node.js 22.22.2 or newer in the 22.x line, 24.15.0 or newer in the 24.x line, or 26.0
or newer (developed and tested with 26.14.0), npm, Docker. This matches the engines range in the
lockfiles (`^22.22.2 || ^24.15.0 || >=26`); jsdom needs these versions, and Node 20 does not work
with the installed tools.

Run each command block below in its own terminal, starting at the repository root. Never include
`backend/.env` in a submission ZIP: it is ignored by Git, and only `.env.example` belongs in the
archive.

### 1. MongoDB

```bash
docker compose up -d
```

This starts a persistent single-node replica set (`127.0.0.1:27017`, database `event_tickets`) with a
named volume. Transactions need a replica set, so the app never uses an in-memory database.

### 2. Backend

```bash
cd backend
cp .env.example .env        # then set JWT_SECRET and ADMIN_PASSWORD
npm install
npm run seed:admin          # creates the admin from ADMIN_* in .env
npm run dev                 # http://127.0.0.1:4000
```

Environment variables (see `backend/.env.example`):

| Name | Purpose |
| --- | --- |
| `NODE_ENV` | `development`, `test` or `production` |
| `PORT` | API port, default 4000 |
| `MONGODB_URI` | MongoDB connection string with `replicaSet=rs0` |
| `JWT_SECRET` | At least 32 characters; empty in the example, and the app refuses to start until it is set |
| `JWT_EXPIRES_IN` | Token lifetime, for example `1h` |
| `CORS_ORIGINS` | Comma-separated allow-list |
| `AUTH_RATE_LIMIT_MAX` | Auth requests per 15 minutes per IP |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used by `npm run seed:admin` only; the password is empty in the example, so the seed refuses it |

Note: `dotenv` does not override variables that already exist in the shell. If your shell sets
`PORT`, start with `PORT=4000 npm run dev` (and set the Vite proxy target to match).

### 3. Frontend

```bash
cd frontend
npm install
npm run dev                 # http://127.0.0.1:5173, proxies /api to 127.0.0.1:4000
```

Production build: `npm run build && npm run preview`. The preview server on `127.0.0.1:4173`
proxies `/api` to `127.0.0.1:4000`, the same way the dev server does.

## Tests

Run each block in a separate terminal, from the repository root. A single terminal that runs
`cd backend` and then `cd frontend` ends up in `frontend/frontend`.

```bash
cd backend
npm test                    # 131 tests: unit + HTTP integration on a real MongoDB replica set
npm run test:coverage
npm run lint
npm run typecheck
```

```bash
cd frontend
npm test                    # 30 tests: forms, dialogs, disabled states, admin-only UI
npm run test:coverage
npm run lint
npm run typecheck
```

Coverage targets: backend at least 90% lines, frontend at least 80% lines. The measured numbers are
in [docs/test-report.md](docs/test-report.md); the three services are between 94.7% and 100% lines.

End-to-end API check against the running stack (start MongoDB, the API and the SPA first):

```bash
node scripts/verify-e2e.mjs > docs/e2e-verification.md
```

Real browser check with Playwright (install it first, for example `npm install --no-save playwright`
and `npx playwright install chromium`):

```bash
node scripts/browser-verify.mjs
```

MongoDB persistence was checked by restarting the container: event, booking and user counts and the
API response were identical before and after the restart.

## Screenshots

Captured in Chromium with Playwright on 2026-12-11. The database was cleared first, then the
browser run created its own events and bookings. The full run is recorded in
[docs/browser-verification.md](docs/browser-verification.md).

![Dashboard](docs/screenshots/10-dashboard.png)

- [Sign in](docs/screenshots/01-sign-in.png)
- [Sign in with the server error](docs/screenshots/02-sign-in-error.png)
- [Register, filled form](docs/screenshots/03-register.png)
- [Register with a duplicate email](docs/screenshots/04-register-duplicate.png)
- [Admin: add an event](docs/screenshots/05-admin-add-event.png)
- [Admin: events list](docs/screenshots/06-admin-events.png)
- [Admin: edit an event](docs/screenshots/07-admin-edit-event.png)
- [Admin: add seats](docs/screenshots/08-admin-add-seats.png)
- [Admin: delete confirmation](docs/screenshots/09-admin-delete-confirm.png)
- [Dashboard, 1280 px](docs/screenshots/10-dashboard.png)
- [Filter applied](docs/screenshots/11-filters.png)
- [Booking dialog with the running total](docs/screenshots/12-booking-dialog.png)
- [Toast after booking](docs/screenshots/13-booking-toast.png)
- [My bookings](docs/screenshots/14-my-bookings.png)
- [Toast after cancelling](docs/screenshots/15-cancel-toast.png)
- [Admin: delete refused for confirmed bookings](docs/screenshots/16-admin-delete-blocked.png)
- [Dashboard, 375 px](docs/screenshots/17-mobile-dashboard.png)
- [Booking dialog, 375 px](docs/screenshots/18-mobile-booking.png)
- [Dashboard, 768 px](docs/screenshots/19-tablet-dashboard.png)
- [Dashboard, 320 px](docs/screenshots/20-mobile-320.png)

## Assumptions and trade-offs

- Every events and bookings endpoint needs a valid JWT. The server loads the account on every
  request, so a deleted user or a changed role takes effect immediately.
- Registration always creates a normal user and rejects a `role` field. The admin is created by
  `npm run seed:admin`, which reads credentials from the environment and is idempotent.
- Event codes are trimmed and uppercased, with a unique index. Concurrent duplicate creates return
  409 because the index is the real guard.
- `PUT /api/events/:id` never accepts `seatsAvailable`. Seats change only through booking, cancel and
  add-seats, which prevents lost updates.
- Booking runs one conditional `findOneAndUpdate` (enough seats, not started) and the insert in the
  same transaction. The transaction retries transient errors, and the callback does database work
  only.
- Cancellation uses the event's current start time, not the snapshot, and flips the booking with a
  conditional update before returning the seats.
- Deleting an event with confirmed bookings returns 409. Bookings keep a snapshot of code, name,
  venue and start time, so cancelled history stays readable after deletion.
- Search returns upcoming events only. Lists return everything upcoming by default, with optional
  `page` and `limit` (max 100).
- Tickets per booking are capped at 10,000, prices at ₹10,00,000, and names, venues and codes have
  length limits. Body numbers are not coerced, so `"2"`, `1.5`, `0` and `-1` all fail.
- The 100,000 seat limit applies when an event is created and when seats are added. The cap is
  enforced by the database update, so repeated or parallel add-seat requests cannot pass it. It is
  not a stored total capacity: cancelling a booking returns seats, so availability can rise above
  100,000. A cancellation is never blocked to enforce the cap.
- Passwords are limited to 72 bytes at registration, login and admin seeding, because bcrypt ignores
  bytes after the 72nd. A longer login password is rejected instead of matching its prefix.
- A JWT in `sessionStorage` is readable by JavaScript, so an XSS bug could steal it. An httpOnly
  cookie would need CSRF protection and a same-site deployment. This trade-off keeps the API usable
  by a separate SPA host without cookies.
- The auth rate limit is per process. A real deployment would use a shared store.
- Login compares against bcrypt only when the account exists, so response timing differs slightly
  between an unknown email and a wrong password. The error message is identical.
- No idempotency keys: a retried booking creates a second booking. The kata does not need them.
- No queues, caches or microservices. For scale: an outbox for emails, Redis for rate limits and
  caching, and read replicas for search.

## My AI Usage

Facts from the work in this repository, with no reflection added:

- **Tools used:**
  - **Freebuff (Buffy coding agent):** wrote the code, the tests and the documents in this
    repository, and ran the verification commands. Playwright drove Chromium for the browser checks
    and screenshots.
  - **Claude:** wrote the master prompt and the code reviews and fix lists that drove the audit
    rounds. It suggested specific fixes, such as clearing the query cache on sign-out; Freebuff
    applied most of them.
  - **ChatGPT:** wrote further reviews and audit discussions, including the sign-out cache and the
    seat-cap findings. It did not write application code.
  - No AI wrote the reflection below.
  - Commits carry `Co-authored-by` trailers for Freebuff and Claude. ChatGPT gave written reviews
    only, so no commit names it as a co-author; the history was not rewritten to add one.
- **What the AI did:** scaffolded the repository and configuration; wrote failing tests before the
  code for many backend behaviours (the frontend screens and their tests arrived in one commit, and
  the authentication tests arrived with the code); wrote the API, the UI, the end-to-end script, the
  browser script and the documentation drafts.
- **What the AI changed after verification:** it found that a page reload logged the user out
  because the first API request ran before the token was read. It added a failing frontend test
  (`sends the stored token on the first request after a reload`), moved the token read to request
  time, and the test now passes.
- **What the AI changed after the review:** it fixed seven defects with a failing test first in each
  case: all upcoming events load, My Bookings shows live details, date filters use the local day,
  413 and 403 instead of 500, past start times and empty updates are refused, transaction reads use
  the session, and the Events link resets the filters.
- **What the later reviews changed:** the sign-out leak (logout now clears the query cache), a past
  start time on update (now refused), fail-safe example credentials, the Node engine range, a
  transaction retry test and single-toast display. Each code fix except the single-toast change has a
  failing test commit first; that change (`d2094fc`) touches only `Toaster.tsx` and has no test.
- **Verification the AI ran:** backend and frontend suites, type-check, lint, production build,
  `npm audit`, the API end-to-end script, the Playwright browser run, and a MongoDB restart check.
- **Human work still required:** review every file, capture your own view of the running app if you
  wish, export the AI chat history into `prompts/`, and write the reflection below in your own words.

### Reflection (write this yourself)

_Not written by the AI on purpose. Add your own reflection here._

## AI chat history

`prompts/` contains only `README.md`; the conversation exports are **not** in the repository. The
original sessions cannot be reconstructed from this code, so they must be exported by the candidate:

1. `prompts/01-build-session.<json|md>` — the session that scaffolded the project and built the
   backend and frontend.
2. `prompts/02-verification-session.<json|md>` — this audit and verification session.
3. One export for each Claude and ChatGPT conversation used for prompts or reviews, named by the
   tool and the date.

Export them in the tool's own format, unedited, one file per session. See
`prompts/README.md` for the naming rule.

## Submission

Everything in this repository is committed. Still yours to do: push it, add the AI exports above and
write the reflection, then send the link.
