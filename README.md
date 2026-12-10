# Event Ticket Booking System

A full-stack box office: admins publish events, people book seats, cancel before the show starts and
see their history. Built for the Incubyte TDD kata with a red → green → integrate → refactor loop and
a commit history that shows each step.

- **Backend:** Node.js, TypeScript (strict), Express 5, MongoDB + Mongoose, Zod, JWT, bcrypt.
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query.
- **Tests:** Vitest, Supertest, `mongodb-memory-server` (replica set), React Testing Library, MSW.

## What it does

- Register and log in. Registration always creates a normal user; admins come from a seed script.
- Admins create, edit, delete events and add seats.
- Everyone signed in can list upcoming events, search and filter them, and book tickets.
- Seats are reserved atomically, so parallel bookings cannot oversell.
- A booking stores a snapshot of the event and the price at the time of booking.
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
| `POST /api/events/:id/add-seats` | Admin | 200 `data: Event` | 400, 401, 403, 404 |
| `GET /api/bookings/me` | User | 200 `data: Booking[]`, newest first | 401 |
| `POST /api/bookings/:id/cancel` | Owner | 200 `data: Booking` | 400, 401, 403, 404, 409 |

Search parameters: `name`, `venue`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice`,
`page`, `limit`. All are optional and combinable, ranges are inclusive, text matching is partial and
case-insensitive. Reversed ranges are rejected. Malformed ids return 400.

## Setup and run

Requirements: Node.js 20 or newer (developed with Node 26), npm, Docker.

### 1. MongoDB

```bash
docker compose up -d
```

This starts a persistent single-node replica set (`127.0.0.1:27017`, database `event_tickets`) with a
named volume. Transactions need a replica set, so the app never uses an in-memory database.

### 2. Backend

```bash
cd backend
cp .env.example .env        # then edit the values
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
| `JWT_SECRET` | At least 32 characters; the app refuses to start without it |
| `JWT_EXPIRES_IN` | Token lifetime, for example `1h` |
| `CORS_ORIGINS` | Comma-separated allow-list |
| `AUTH_RATE_LIMIT_MAX` | Auth requests per 15 minutes per IP |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used by `npm run seed:admin` only |

Note: `dotenv` does not override variables that already exist in the shell. If your shell sets
`PORT`, start with `PORT=4000 npm run dev` (and set the Vite proxy target to match).

### 3. Frontend

```bash
cd frontend
npm install
npm run dev                 # http://127.0.0.1:5173, proxies /api to 127.0.0.1:4000
```

Production build: `npm run build && npm run preview`.

## Tests

```bash
cd backend
npm test                    # 105 tests: unit + HTTP integration on a real MongoDB replica set
npm run test:coverage
npm run lint
npm run typecheck

cd frontend
npm test                    # 18 tests: forms, dialogs, disabled states, admin-only UI
npm run test:coverage
npm run lint
npm run typecheck
```

Coverage targets: services at least 95% (all three services are at 100% lines), backend at least 90%,
frontend at least 80%. See [docs/test-report.md](docs/test-report.md).

End-to-end check against the running stack (start MongoDB, the API and the SPA first):

```bash
node scripts/verify-e2e.mjs > docs/e2e-verification.md
```

## Screenshots

The app is running; capture these screens and save them in `docs/screenshots/`:

1. Sign in page (`/login`)
2. Register page with a field error (`/register`)
3. Dashboard with ticket-stub cards (also at 375 px, 768 px and 1280 px wide)
4. Dashboard with a filter applied, URL showing the filters
5. Booking dialog with the running total
6. A sold-out card and a started card with disabled Book buttons
7. My bookings with one cancellable and one cancelled booking
8. Admin: manage events list
9. Admin: add event dialog
10. Admin: add seats dialog
11. Admin: delete confirmation dialog
12. Toast after booking and after cancelling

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

- **Tool used:** Freebuff (the Buffy coding agent) for this whole session.
- **What it did:** scaffolded the repository and configuration, wrote failing tests first and then
  the code to pass them, ran the suites, wrote the end-to-end check script, and drafted this README.
- **What I did:** reviewed every file, ran the checks myself, and I will write the reflection in my
  own words below.

Reflection: _(write this yourself.)_

## AI chat history

`prompts/` holds every AI session for this assessment, exported exactly as the tool saves it. Do not
summarise or edit it.

## Submission

Push this repository with the full commit history, add your screenshots and the reflection above, then
send the link.
