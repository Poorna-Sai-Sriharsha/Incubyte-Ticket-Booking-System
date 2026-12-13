# Requirements traceability

Every requirement in the assessment instructions and the build prompt, broken down by me into 63
points, mapped to the code and the test that proves it. The original assessment PDF is not in the
repository, so these points are not a line-by-line copy of it. Tests are named as they appear in the
suites.

| # | Requirement | Code | Test that proves it |
| --- | --- | --- | --- |
| 1 | Register a user | `modules/auth/auth.service.ts` `register` | `tests/integration/auth.test.ts` → "creates a normal user and never returns the password hash" |
| 2 | Login and receive a token | `modules/auth/auth.service.ts` `login`, `modules/auth/token.ts` | "returns a token and the user for valid credentials" |
| 3 | Token-based protection of events and bookings | `middleware/authenticate.ts` | "rejects a request without a token", "rejects a token with a bad signature", `tests/integration/events.test.ts` → "requires a token" |
| 4 | Admin-only event endpoints | `middleware/requireAdmin.ts`, `modules/events/event.routes.ts` | "accepts a valid token and returns 403 for a normal user on an admin route", "rejects a normal user with 403 and an anonymous request with 401" |
| 5 | Create event with id, code, name, venue, category, date, price, seats | `modules/events/event.service.ts` `create`, `modules/events/event.model.ts` | "lets an admin create an event and returns the event shape" |
| 6 | Unique event code on create and update | `event.model.ts` unique index, `event.service.ts` `create`/`update` | "rejects a duplicate code whatever the letter case" (create), "rejects a duplicate code on update", "maps a unique index error from a racing request to 409" (unit) |
| 7 | Events listed are upcoming and soonest first | `event.repository.ts` `listUpcoming` | "returns upcoming events soonest first with a total" |
| 8 | Update an event (admin) | `event.service.ts` `update` | "updates event details", "returns 404 for an unknown event and 400 for a malformed id", "rejects moving an event with confirmed bookings into the past" |
| 9 | Delete an event (admin) | `event.service.ts` `remove` | "deletes an event and returns 204 with an empty body", "refuses to delete an event with confirmed bookings" |
| 10 | Add seats (admin) | `event.repository.ts` `addSeats` | "adds seats and returns the event", "rejects zero or fractional seats" |
| 11 | Search by name, venue, category, date range, price range, combinable | `event.repository.ts` `search`, `event.service.ts` `search` | `tests/integration/search.test.ts` (9 tests: partial text, category, inclusive ranges, combinations, reversed ranges, literal regex, upcoming only) |
| 12 | Ticket count is a whole number, at least 1, at most the seats left | `modules/bookings/booking.schema.ts`, `event.repository.ts` `reserveSeats` | `tests/integration/bookings.test.ts` → five parameterized cases (zero, negative, fraction, string, missing) plus "refuses more tickets than are available and leaves seats unchanged" |
| 13 | Seats must not change on a rejected booking | `event.repository.ts` `reserveSeats` (conditional update inside a transaction) | "refuses more tickets than are available and leaves seats unchanged", "refuses to book an event that already started", "restores the seats when the booking insert fails" |
| 14 | A started event cannot be booked | `booking.service.ts` `book` (`startsAt > now`) | "refuses to book an event that already started" (asserts `EVENT_STARTED` and unchanged seats) |
| 15 | Booking record stores user, event, tickets, total, bookedAt, status | `modules/bookings/booking.model.ts`, `booking.service.ts` | "books tickets and returns the booking shape", unit "writes the snapshot, price and total from the reserved event" |
| 16 | Price at booking time is kept | `booking.service.ts` (unitPrice from the reserved document) | "keeps the price from the moment of booking after the event price changes" |
| 17 | Only the owner can cancel | `booking.service.ts` `cancel`, `booking.repository.ts` `markCancelled` | "refuses a user who did not make the booking", "refuses a normal user with 403" style check in `cancellation.test.ts` |
| 18 | Cancel only before the event starts, once | `booking.service.ts` `cancel`, conditional `markCancelled` | "refuses cancellation after the event started", "refuses a second cancellation and returns the seats only once" |
| 19 | Cancelling returns the seats | `event.repository.ts` `releaseSeats` | "cancels a booking before the event starts and returns the seats", "returns the seats exactly once for parallel cancellations" |
| 20 | My bookings, newest first, only my own | `booking.repository.ts` `listByUser` | "lists only the bookings of the logged-in user, newest first" |
| 21 | `canCancel` computed on the server | `booking.service.ts` `listMine`, `booking.presenter.ts` | "reports canCancel false for a booking whose event has started", "offers Cancel only where canCancel is true" (frontend) |
| 22 | 20 parallel bookings for 5 seats sell exactly 5 | `reserveSeats` + `inTransaction` | `bookings.test.ts` → "sells exactly 5 seats to 20 parallel bookings" |
| 23 | Parallel creates with one code yield one event | unique index + service mapping | `events` "rejects a duplicate code whatever the letter case"; unit "maps a unique index error from a racing request to 409" |
| 24 | Delete cannot race a booking | `event.service.ts` `remove` (count + delete in one transaction) | Unit "refuses to delete an event that still has confirmed bookings"; integration "refuses to delete an event with a confirmed booking" |
| 25 | Money in integer paise, 2 decimals max | `shared/money.ts`, `event.schema.ts` | `tests/unit/money.test.ts`, "rejects a price with more than two decimals" |
| 26 | ISO 8601 with timezone, UTC storage | `event.schema.ts` `startsAt`, presenters | "rejects a start time without a timezone", "…returns the event shape" (asserts `Z` suffix) |
| 27 | No seats through `PUT` | `event.schema.ts` `updateEventSchema` | "refuses to change seats through update" |
| 28 | One error shape everywhere | `shared/errors.ts`, `middleware/errorHandler.ts` | `tests/integration/error-handler.test.ts` (3 tests) |
| 29 | Malformed ids are 400, never 500 | `objectIdSchema` in `event.schema.ts` | "returns 404 for an unknown event and 400 for a malformed id", booking and cancel equivalents |
| 30 | Strict Zod schemas, no body coercion, unknown fields rejected | `auth.schema.ts`, `event.schema.ts`, `booking.schema.ts` | "rejects a role field so registration cannot create an admin", "rejects a string of digits for seatsAvailable", "A string ticket count is rejected", "rejects a missing value" cases |
| 31 | Password hashing, no hash leaves the server | `modules/auth/password.ts` (bcrypt cost 12) | "creates a normal user and never returns the password hash" (also asserts the plain password is absent) |
| 32 | Same login error for unknown email and wrong password | `auth.service.ts` `login` | "gives the same error for an unknown email and a wrong password" (compares the whole body) |
| 33 | JWT secret from env, pinned algorithm, refuses bad config | `config/env.ts`, `modules/auth/token.ts` | `tests/unit/config.test.ts` (5 tests), "rejects a token with a bad signature" |
| 34 | Rate limit on auth routes, 429 | `middleware/rateLimit.ts` | "returns 429 once the limit is passed" |
| 35 | Helmet, CORS allow-list, body size limit | `app.ts`, `middleware/errorHandler.ts` | Helmet has no focused test; "returns 403 for a disallowed origin" and "returns 413 when the body is over the limit" |
| 36 | Prevent NoSQL injection and escape search text | `shared/regex.ts`, `escapeRegex` in `search` | "treats regular expression characters as plain text" |
| 37 | Register page and login page | `pages/LoginPage.tsx`, `pages/RegisterPage.tsx` | "signs in and shows the dashboard", "shows the server message for wrong credentials", "links a field error from the server to the form" |
| 38 | Dashboard of all upcoming events | `pages/DashboardPage.tsx`, `features/events/EventCard.tsx`, `api/endpoints.ts` | "shows every upcoming event when there are more than 50", "shows the running total while choosing tickets", empty and loading states in `filters.test.tsx` |
| 39 | Search and filter UI, kept in the URL, debounced | `features/events/EventFilters.tsx`, `DashboardPage` | "debounces typing and asks the search endpoint with the URL filters" |
| 40 | Book button with ticket picker and total; disabled when sold out or started | `EventCard.tsx`, `BookDialog.tsx` | "disables Book for a sold out event", "disables Book for an event that already started", "shows the running total while choosing tickets", "confirms a booking and announces it". In the live app a started event leaves the upcoming list, so the disabled started state is only reachable through the component test |
| 41 | My bookings with live event details and Cancel only where allowed | `pages/MyBookingsPage.tsx`, `booking.service.ts`, `booking.presenter.ts` | "offers Cancel only where canCancel is true", "cancels a booking and reports the returned seats", "shows the live event details and falls back to the snapshot once the event is deleted" |
| 42 | Admin UI: add, edit, delete, add seats, confirm delete | `pages/AdminPage.tsx`, `features/admin/*` | `admin-actions.test.tsx` (3 tests), `admin.test.tsx` (hides admin from a normal user, sends a signed-out visitor to sign in) |
| 43 | Keyboard accessible dialogs: focus trap, Escape, focus return | `components/Dialog.tsx` | "closes the dialog on Escape and returns focus to the Book control" |
| 44 | Toasts announced to screen readers | `components/Toaster.tsx` (`aria-live`) | Toast text asserted in booking, cancel and admin tests |
| 45 | Token in sessionStorage, cleared on 401, sent on the first request after a reload | `api/client.ts` (`readToken` at request time), `auth/AuthContext.tsx`, `authStore.onUnauthorized` | "sends the stored token on the first request after a reload" (this test failed before the fix) |
| 46 | Persistent MongoDB replica set with a named volume | `docker-compose.yml` | Verified by `docs/e2e-verification.md` (43 checks against the running stack) |
| 47 | Tests use a real MongoDB engine as a replica set | `tests/setup/test-db.ts` | All integration suites |
| 48 | Build, lint and type-check clean | `package.json` scripts | `npm run typecheck`, `npm run lint`, `npm run build` all exit 0 |
| 49 | README with setup, API, assumptions, AI usage, screenshots | `README.md` | This file and `docs/test-report.md` |
| 50 | Test report from a real run | `docs/test-report.md` | Backend 131 tests, frontend 30 tests, coverage from the run |
| 51 | Screenshots of the working app | `docs/screenshots/` (20 images) | Captured by `scripts/browser-verify.mjs`; run recorded in `docs/browser-verification.md`, 31 of 31 checks (includes 320px) |
| 52 | Database persistence | `docker-compose.yml` named volume | Container restart kept events, bookings and users, and the API still listed them |
| 53 | No hardcoded secrets in the repository | `backend/.env.example` only; `.env` is ignored | `git ls-files` contains no `.env` or credential file; the only passwords in the tree are test fixtures |
| 54 | Date filters from the UI reach the API in the format it accepts | `frontend/src/api/endpoints.ts`, `pages/filters.test.tsx` | "sends a date filter as the user's local day"; the browser run checks the API answers 200 for it |
| 55 | A past start time is refused on create and update, and an empty update is refused | `event.service.ts`, `event.schema.ts` | "rejects a start time in the past", "rejects moving an event with confirmed bookings into the past", "rejects an empty update" |
| 56 | Event reads inside a transaction use the session | `event.repository.ts`, `booking.service.ts` | "reads the event inside the transaction session", "reads the event inside the transaction session on cancel" |
| 57 | The Events link clears the filters | `features/events/EventFilters.tsx`, `pages/DashboardPage.tsx` | "clears the filters when the Events link is clicked" |
| 58 | Oversized bodies and bad origins do not return 500 | `app.ts`, `middleware/errorHandler.ts` | "returns 413 when the body is over the limit", "returns 403 for a disallowed origin" |
| 59 | Login and admin seeding reject passwords over 72 bytes | `auth.schema.ts`, `admin-seed.ts`, `seed-admin.ts` | "rejects a password longer than 72 bytes instead of matching its prefix", "rejects a password longer than 72 bytes" |
| 60 | Event creation and add-seats cannot pass 100,000 seats | `event.repository.ts` (atomic update), `event.service.ts` | "keeps the total capacity at 100000 seats across repeated additions", "keeps the capacity at the cap when many add-seat requests run together". Returned tickets can take availability above the cap; cancellation is never blocked |
| 61 | The ticket label points at the ticket input | `components/Field.tsx` | "ties the ticket label to the ticket input" |
| 62 | Concurrency and authentication edge cases | `tests/integration/edge-cases.test.ts`, `tests/unit/transaction.test.ts` | 13 tests: 10 in edge-cases.test.ts plus 3 in transaction.test.ts (bad algorithm, deleted user, malformed JSON, 100 parallel creates, duplicate-code race, delete/booking race, price/booking race, parallel add seats, last seat, parallel cancels, the transaction wrapper, a simulated retried callback where the fake calls twice and no real transient error is raised) |
| 63 | Session isolation on the client | `auth/AuthContext.tsx` (`queryClient.clear()` on logout and on a new sign-in), `pages/MyBookingsPage.tsx` (user id in the key), `api/client.ts`, `test/utils.tsx` (production `staleTime`) | "does not show the previous user bookings after signing in as someone else" (sign-out flow) and "… after a direct sign-in as someone else" (no sign-out); both fail without the cache clear |

## Known gaps and weak spots (honest list)

1. **TDD order broke in places.** Cancellation logic was written in the booking phase before its tests.
   The admin seed and the server bootstrap were tested after implementation, and one commit
   (`feat: cancel bookings and return the seats (green)`) also contains the seed, server and unit tests
   because `git add backend` staged everything. The frontend screens and their tests arrived together
   in `feat: box office dashboard, bookings and admin screens`. There is one `refactor:` commit
   (`7a42071`, sync the filter state during render instead of an effect); the history has no
   dedicated refactor phase. The repository holds 30 commits in total. This is recorded here so the
   history is not read as a complete red → green loop.
2. **A real bug shipped and was fixed later.** After a page reload the first API request ran before
   the token was read, so the app logged the user out. The browser audit found it; a failing test
   (`sends the stored token on the first request after a reload`) was added first, then
   `api/client.ts` was changed to read the token at request time. The earlier test suite missed it
   because MSW does not check the header.
3. **The started event state is unreachable in the live dashboard.** The list contains upcoming
   events only, and the API now refuses to create an event in the past, so no event can show the
   disabled Started button. The state is covered by a component test only.
4. **Helmet** has no focused test. The CORS and body size limits are tested at the app level.
5. **Branch coverage** is below the line coverage on both suites; the targets set in the prompt cover
   lines, statements and functions. See `docs/test-report.md` for the numbers from the latest run.
6. **No live deployment** was made, so the server still listens on `127.0.0.1`, `tsx` is a dev
   dependency, and no live link exists. The link was optional and not requested.
7. **Admin UI lists upcoming events only**, matching `GET /api/events`. A started event cannot exist
   now, so this only matters for historical data.
8. **The AI chats are not in the repository as exports.** The original sessions were not exported
   and cannot be rebuilt. `docs/AI-USAGE.md` says so, and `prompts/01-master-prompt.md` and
   `prompts/02-verification-prompts.md` hold the prompts as written, not the raw chats.
9. **The local `.env` must not be shipped.** `backend/.env` exists on this machine but is ignored by
   Git and is not tracked. Exclude it from any submission ZIP; `backend/.env.example` is the safe
   file.
10. **No demo data or seed for events.** The database starts empty apart from the admin.
11. **Capacity can pass 100,000 after a cancellation.** The cap is checked on create and add-seats
    only. A returned ticket is always credited, so availability can reach 100,001. A stored
    `totalCapacity` field was deliberately not added: it would change the data model and existing
    records for a limit the assessment does not ask for.
12. **The auth rate limit is per IP and low by default** (20 requests per 15 minutes,
    `AUTH_RATE_LIMIT_MAX`). Repeated browser runs in a short window get 429, so the API must be
    restarted or the limit raised while re-running `scripts/browser-verify.mjs`.

## Verification of this document against the repository

Checked on 12 December 2026 against the code, the tests and the Git history in this repository. The
original assessment PDF is not stored in the repository, so the 63 requirements are the author's
breakdown of `prompts/01-master-prompt.md` and the review prompts in `prompts/02-verification-prompts.md`.

What I checked:

- Code paths: every file named in the Code column exists.
- Test files: every path named in the Test column exists.
- Test counts: backend 131 tests in 14 files, frontend 30 tests in 7 files. search.test.ts has 9
tests, edge-cases.test.ts has 10, transaction.test.ts has 3, and docs/e2e-verification.md records
43 of 43 checks passed.
- Coverage: backend 94.51% statements, 87.41% branches, 99.14% functions, 97.82% lines; frontend
87.5 / 74.34 / 79.75 / 88.54.
- The `refactor:` commit `7a42071` exists. The single-toast change is folded into `d57edb8`.
- Screenshots: 20 PNG files in `docs/screenshots`.
- Build, lint and type-check: backend and frontend both clean.

Corrections made in this pass:

- Requirement 12: the parameterized block has five cases, plus one more separate case (more tickets
  than available).
- Requirement 62: the 13 tests are 10 in edge-cases.test.ts plus 3 in transaction.test.ts.

No other change was needed; all file paths and test names match the repository.
