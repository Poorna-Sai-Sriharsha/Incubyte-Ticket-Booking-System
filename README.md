# The Box Office — Event Ticket Booking System
A full-stack ticket booking application. Admins publish events and add seats. Signed-in users
browse events, search and filter them, book tickets, cancel a booking before the show starts, and read
their own history. Every seat is claimed inside a MongoDB transaction, so two people can never buy the
same last seat.

This project was built for the Incubyte TDD kata. This file is the entry point for the whole
submission: it explains the design, shows how to run the app, lists every endpoint, and points to the
proof for every claim. The proof lives in `docs/` and `prompts/`.

**Live app:** <https://incubyte-ticket-booking-system.netlify.app>

**Live API:** <https://incubyte-ticket-booking-backend.onrender.com/api> The API base URL does not serve a webpage or API documentation. Opening it directly returns 404 ROUTE_NOT_FOUND because no root route is defined. This is expected behaviour. The actual REST endpoints are available under /api.

**API reachability check:** <https://incubyte-ticket-booking-backend.onrender.com/api/events> This protected endpoint returns 401 UNAUTHENTICATED when accessed without a valid authentication token. This confirms that the API is reachable and responding correctly.

**Code:** <https://github.com/Poorna-Sai-Sriharsha/Incubyte-Ticket-Booking-System>

**Admin login:** `admin@example.com` / `admin-password-123`

Change this password before you use the site for real. The live admin password is the
`ADMIN_PASSWORD` value in the Render settings.

The live site uses free hosting plans. The API may stop after a period of inactivity. The first
request after that can take about 50 seconds while the service starts. See
[section 8](#8-deployment).

## Contents

1. [What this project is](#1-what-this-project-is)
2. [What the app does](#2-what-the-app-does)
3. [Tech stack](#3-tech-stack)
4. [Architecture](#4-architecture)
5. [Workflows](#5-workflows)
6. [API reference](#6-api-reference)
7. [Money, dates and limits](#7-money-dates-and-limits)
8. [Deployment](#8-deployment)
9. [Setup and run locally](#9-setup-and-run-locally)
10. [Project structure](#10-project-structure)
11. [Testing and verification](#11-testing-and-verification)
12. [Screenshots](#12-screenshots)
13. [Requirements traceability](#13-requirements-traceability)
14. [Prompts and AI records](#14-prompts-and-ai-records)
15. [My AI Usage](#15-my-ai-usage)
16. [Assumptions and trade-offs](#16-assumptions-and-trade-offs)

## 1. What this project is

The app is a small box office with a REST API and a single-page web client. It solves one problem:
sell a limited number of seats to many people at the same time, without overselling and without
losing money details.

Four ideas shape the design:

1. **The database is the guard.** Seat counts change with one conditional update inside a
   transaction. The API never reads a count, decides in memory, and writes it back.
2. **The rules live in one place.** Controllers only translate HTTP. Services hold the business
   rules. Repositories only talk to MongoDB. Unit tests replace the repositories and the clock.
3. **Money is an integer.** Prices are stored in paise. Rupees appear only in API responses.
4. **History survives deletion.** A booking keeps a snapshot of the event name, venue, code and start
   time. A cancelled booking stays readable after the admin deletes the event.

## 2. What the app does

| Role | What the person can do |
| --- | --- |
| Visitor | Open the sign-in and register pages. Nothing else. Protected routes redirect to `/login`. |
| User | List upcoming events, search and filter them, book 1 to 10,000 tickets, see "My bookings", cancel an own booking once before the event starts. |
| Admin | Everything a user can do, plus create, edit and delete events, and add seats. The admin area is hidden from normal users. |

Behaviour that matters:

- Registration always creates a normal user. The request cannot ask for the admin role.
- The first admin comes from `npm run seed:admin`, which reads `ADMIN_*` settings and can run again
  without making a duplicate.
- Booking is refused when the event already started, when seats are short, or when the ticket count
  is invalid.
- Deleting an event with confirmed bookings is refused with `409 EVENT_HAS_BOOKINGS`.
- The app shows toast messages, disables sold-out and started events, keeps filters in the URL, and
  works at 320 px width.

## 3. Tech stack

| Layer | Choice | Why |
| --- | --- | --- |
| API runtime | Node.js 22/24/26, TypeScript strict, Express 5 | Small surface, typed errors, first-class async. |
| Database | Local: MongoDB 7.0.50 in Docker, single-node replica set `rs0`. Hosted: MongoDB Atlas M0, server 8.0.40 | Transactions need a replica set, and both sides are a replica set. Document shape fits events and bookings. |
| Validation | Zod | One schema validates body, query and params, and produces the error `details`. |
| Auth | JWT (HS256) + bcrypt | Stateless API, no cookie storage, simple SPA hosting. |
| API tests | Vitest, Supertest, `mongodb-memory-server` replica set | Real Mongo engine, real transactions, no Docker needed in CI. |
| UI | React 19, Vite, Tailwind CSS v4, React Router, TanStack Query | Fast dev loop, small bundle, cached server state. |
| UI tests | React Testing Library, Vitest, MSW | Test screens through the user, with a mocked network. |
| Tooling | ESLint, Prettier, `tsc --noEmit`, Playwright (optional) | Lint, types, real browser proof. |

## 4. Architecture

### 4.1 System overview

```mermaid
flowchart LR
  subgraph Browser["Browser"]
    SPA["React 19 SPA<br/>Tailwind, React Router, TanStack Query"]
  end

  subgraph Local["Local machine 127.0.0.1"]
    Vite["Vite dev server :5173<br/>proxies /api to :4000"]
    API["Express 5 API :4000<br/>TypeScript, Zod, JWT"]
  end

  subgraph Docker["Docker"]
    Mongo[("MongoDB 7 :27017<br/>replica set rs0<br/>named volume")]
  end

  SPA -->|"JSON over HTTP"| Vite
  Vite -->|"/api/*"| API
  API -->|"Mongoose, transactions"| Mongo
  API -->|"bcrypt, JWT"| API
```

The SPA never talks to MongoDB. The Vite proxy keeps one origin in development, so CORS stays simple.
The API is stateless: a token and the database hold all state, so several API processes can run
behind a load balancer.

### 4.2 Request path inside the backend

```mermaid
flowchart TB
  Req["HTTP request"] --> MW["Middleware chain<br/>helmet, cors, json 16kb"]
  MW --> Auth["authenticate<br/>verify JWT, load the user"]
  Auth --> Admin["requireAdmin<br/>role check for admin routes"]
  Admin --> Val["validate<br/>Zod body, query, params"]
  Val --> Ctl["Controller<br/>maps input to a service call"]
  Ctl --> Svc["Service<br/>business rules, clock, transactions"]
  Svc --> Repo["Repository<br/>Mongo queries and updates"]
  Repo --> Model["Mongoose model<br/>schema, index"]
  Model --> DB[("MongoDB")]
  Svc -.-> Shared["shared/<br/>errors, clock, money, transaction"]
  Ctl -.-> Err["errorHandler<br/>one error shape"]
```

Each module has the same files: `*.routes.ts`, `*.controller.ts`, `*.service.ts`,
`*.repository.ts`, `*.model.ts`, `*.schema.ts`, plus a presenter for the response shape. The router
receives its dependencies: controllers, `authenticate`, `requireAdmin`. `createApp` wires the
production repositories. Tests pass fakes and a fixed clock to `createServices`.

### 4.3 Frontend structure

```mermaid
flowchart LR
  P["Pages<br/>Dashboard, MyBookings, Admin,<br/>Login, Register"] --> Q["TanStack Query<br/>cache, retries, invalidation"]
  Q --> E["api/endpoints.ts<br/>typed calls"]
  E --> C["api/client.ts<br/>fetch, Bearer token, error mapping"]
  C --> API["/api"]
  P --> A["AuthContext<br/>user, login, logout"]
  A --> S["sessionStorage<br/>token + user"]
  P --> R["ProtectedRoute<br/>signed-in check, admin check"]
  P --> U["UI parts<br/>Button, Dialog, Field, Toaster"]
```

Notes:

- The token is stored in `sessionStorage`. Logout clears the token, the user and the whole query
  cache, so the next account never sees the previous one's data.
- The dashboard asks for all upcoming events with no `page` or `limit`, so more than 50 events are
  shown (a bug found in review and fixed).
- Date filters are built in local time, then sent as ISO strings with a timezone.

### 4.4 Data model

```mermaid
erDiagram
  USER ||--o{ BOOKING : "makes"
  EVENT ||--o{ BOOKING : "is booked in"
  BOOKING ||--|| SNAPSHOT : "keeps"

  USER {
    ObjectId _id
    string name
    string email
    string passwordHash
    string role
    date createdAt
    date updatedAt
  }

  EVENT {
    ObjectId _id
    string code
    string name
    string venue
    string category
    date startsAt
    number ticketPrice
    number seatsAvailable
    date createdAt
    date updatedAt
  }

  BOOKING {
    ObjectId _id
    ObjectId userId
    ObjectId eventId
    number tickets
    number unitPrice
    number totalPrice
    date bookedAt
    string status
    date cancelledAt
  }

  SNAPSHOT {
    string code
    string name
    string venue
    date startsAt
  }
```

Collections and indexes:

| Collection | Fields that matter | Indexes |
| --- | --- | --- |
| `users` | `email` lowercased and unique; `passwordHash`; `role` = `user` or `admin` | unique `email` |
| `events` | `code` trimmed and uppercased, unique; `ticketPrice` in paise; `seatsAvailable`; `startsAt` | unique `code`, `startsAt`, `category + startsAt`, `ticketPrice` |
| `bookings` | `eventSnapshot`, `tickets`, `unitPrice`, `totalPrice`, `bookedAt`, `status`, `cancelledAt` | `userId + bookedAt` (desc), `eventId + status` |

The unique indexes are the real guard for duplicate emails and duplicate event codes. Two parallel
creates can both pass a "does it exist" check, but only one can pass the index.

### 4.5 Local runtime topology

```mermaid
flowchart TB
  subgraph Host["Your computer"]
    B["Browser<br/>http://127.0.0.1:5173"]
    V["Vite :5173"]
    N["Node API :4000"]
    subgraph D["Docker container event-ticket-mongo"]
      M[("MongoDB 7 :27017<br/>replica set rs0")]
    end
    VOL[("Volume<br/>event-ticket-mongo-data")]
  end
  B --> V
  V --> N
  N --> M
  M --> VOL
```

The `mongo-init` one-shot container runs `rs.initiate` and exits. The volume keeps the data when the
container restarts; this was checked by restarting the container and comparing counts.

### 4.6 Hosted topology

```mermaid
flowchart LR
  B["Browser"] -->|"HTTPS"| N["Netlify<br/>static SPA<br/>rewrite /api/*"]
  N -->|"proxy, status 200"| R["Render<br/>Express 5 on 0.0.0.0:$PORT"]
  R -->|"mongodb+srv, transactions"| A[("MongoDB Atlas<br/>database event_tickets<br/>replica set")]
```

In the hosted setup the browser still calls one origin. Netlify rewrites `/api/*` to the Render host,
so the SPA and the API look like one site. The local setup in 4.5 keeps the Vite proxy instead.

## 5. Workflows

### 5.1 Booking a ticket

```mermaid
sequenceDiagram
  autonumber
  actor U as User in the SPA
  participant V as Vite proxy
  participant A as Express API
  participant S as BookingService
  participant DB as MongoDB rs0

  U->>V: POST /api/events/:id/book { tickets }
  V->>A: forward
  A->>A: authenticate, validate body and id
  A->>S: book(userId, eventId, tickets)
  S->>DB: start transaction
  S->>DB: events.findOneAndUpdate({ _id, startsAt > now, seatsAvailable >= tickets }, { $inc: seatsAvailable })
  alt no document matched
    DB-->>S: null
    S->>DB: events.findById(id)
    S-->>A: 404 EVENT_NOT_FOUND or 409 EVENT_STARTED / INSUFFICIENT_SEATS
    A-->>U: error envelope
  else seat claimed
    S->>DB: bookings.insertOne(snapshot, tickets, unitPrice, totalPrice)
    S->>DB: commit
    DB-->>S: booking
    S-->>A: booking
    A-->>U: 201 data: Booking
  end
```

Why this is safe:

- The conditional update is the only place that lowers `seatsAvailable`. MongoDB applies it
  atomically per document, so two requests cannot both pass a stale check.
- The seat claim and the booking insert run in one transaction. If the insert fails, the seats are
  not lost.
- The transaction retries transient errors. The callback contains database work only, which is
  required for a safe retry.
- The price is copied into the booking at that moment, so a later price change does not rewrite
  history.

Proof: `backend/tests/integration/bookings.test.ts` runs 20 parallel bookings for 5 seats and checks
that exactly 5 succeed. `docs/manual-testing.md` section F and G4 repeat this by hand.

### 5.2 Cancelling a booking

```mermaid
flowchart TD
  Start["POST /api/bookings/:id/cancel"] --> Auth{"Token valid?"}
  Auth -- no --> E401["401 UNAUTHENTICATED"]
  Auth -- yes --> Load["Load booking"]
  Load --> Own{"Owner of the booking?"}
  Own -- no --> E403["403 FORBIDDEN"]
  Own -- yes --> Status{"Status confirmed?"}
  Status -- no --> E409["409 ALREADY_CANCELLED"]
  Status -- yes --> Started{"Event start time > now?"}
  Started -- no --> E409b["409 EVENT_STARTED"]
  Started -- yes --> Flip["Conditional update<br/>status = cancelled, cancelledAt = now"]
  Flip --> Seats["$inc seatsAvailable by tickets"]
  Seats --> Ok["200 data: Booking<br/>canCancel = false"]
```

The cancel check uses the event's current start time, not the snapshot. The status flip is
conditional, so two parallel cancels return one success and one `409`. Cancelling returns the seats,
so availability can rise above the 100,000 cap. That is intended: a paid seat is never taken away.

Proof: `backend/tests/integration/cancellation.test.ts`, `docs/manual-testing.md` section G5.

### 5.3 Event lifecycle for the admin

```mermaid
stateDiagram-v2
  [*] --> Published: POST /api/events (code, future start, seats)
  Published --> Published: PUT /api/events/:id (no seats field)
  Published --> Published: POST /api/events/:id/add-seats
  Published --> Deleted: DELETE /api/events/:id
  Published --> Started: startsAt passes
  Started --> Deleted: DELETE allowed when no confirmed booking
  Deleted --> [*]
  note right of Published
    DELETE returns 409 EVENT_HAS_BOOKINGS
    while a confirmed booking exists.
  end note
```

Rules:

- `PUT` never accepts `seatsAvailable`. Seats move only through booking, cancel and add-seats.
- A past `startsAt` is rejected on create and on update.
- Add-seats is refused when the result would pass 100,000.
- A deleted event leaves its cancelled bookings and their snapshots readable.

### 5.4 Sign in and authorisation

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  participant SPA as SPA
  participant API as Express API
  participant DB as MongoDB

  U->>SPA: email + password
  SPA->>API: POST /api/auth/login
  API->>API: rate limit (20 per 15 min per IP by default)
  API->>DB: users.findOne({ email })
  DB-->>API: user or null
  API->>API: bcrypt.compare (only when the user exists)
  alt match
    API-->>SPA: 200 data { token, user }
    SPA->>SPA: save token in sessionStorage
    SPA->>API: next request with Bearer token
    API->>API: verify signature and expiry
    API->>DB: load the user by id
    API-->>SPA: 200 data
  else no match
    API-->>SPA: 401 INVALID_CREDENTIALS
  end
```

The server loads the account on every request. A deleted user or a changed role takes effect at once,
without waiting for the token to expire.

### 5.5 Error path

```mermaid
flowchart LR
  X["Thrown AppError,<br/>Zod error, or unknown error"] --> H["errorHandler"]
  H --> Known{"Known type?"}
  Known -- AppError --> Out1["status + code + message + details"]
  Known -- Zod --> Out2["400 VALIDATION_ERROR + field details"]
  Known -- body too large --> Out3["413 PAYLOAD_TOO_LARGE"]
  Known -- unknown --> Out4["500 INTERNAL_ERROR, stack hidden"]
```

Every error has the same shape, so the SPA can show one message box and tests can assert one shape.

## 6. API reference

Base URL in development: `http://127.0.0.1:4000/api`. All routes except register and login need
`Authorization: Bearer <token>`.

### 6.1 Conventions

- Success bodies are wrapped: `{ "data": ... }`.
- Lists add `meta.total`. When `page` or `limit` is sent, `meta.page` and `meta.limit` appear too.
- Errors always look like this:

```json
{ "error": { "code": "INSUFFICIENT_SEATS", "message": "Only 3 seats are left", "details": [] } }
```

- Ids are 24-character hex strings. A malformed id returns `400`, not `500`.
- Bodies are limited to 16 kB. A larger body returns `413`.
- The auth routes allow 20 requests per 15 minutes per IP by default. The live site sets
  `AUTH_RATE_LIMIT_MAX=100`. More requests than the limit return `429`.

### 6.2 Endpoints

| # | Method and path | Access | Success | Errors |
| --- | --- | --- | --- | --- |
| 1 | `POST /api/auth/register` | Public | 201 `data: User` | 400, 409 `EMAIL_TAKEN`, 413, 429 |
| 2 | `POST /api/auth/login` | Public | 200 `data: { token, user }` | 400, 401 `INVALID_CREDENTIALS`, 429 |
| 3 | `POST /api/events` | Admin | 201 `data: Event` | 400, 401, 403, 409 `DUPLICATE_EVENT_CODE` |
| 4 | `GET /api/events` | User | 200 `data: Event[]`, `meta`, soonest first | 400, 401 |
| 5 | `GET /api/events/search` | User | 200 `data: Event[]`, `meta` | 400, 401 |
| 6 | `PUT /api/events/:id` | Admin | 200 `data: Event` | 400, 401, 403, 404, 409 |
| 7 | `DELETE /api/events/:id` | Admin | 204, empty body | 400, 401, 403, 404, 409 `EVENT_HAS_BOOKINGS` |
| 8 | `POST /api/events/:id/book` | User | 201 `data: Booking` | 400, 401, 404, 409, 413 |
| 9 | `POST /api/events/:id/add-seats` | Admin | 200 `data: Event` | 400, 401, 403, 404, 409 `SEAT_LIMIT_EXCEEDED` |
| 10 | `GET /api/bookings/me` | User | 200 `data: Booking[]`, newest first | 401 |
| 11 | `POST /api/bookings/:id/cancel` | Owner | 200 `data: Booking` | 400, 401, 403, 404, 409 |

Route order matters: `/search` is declared before `/:id`. Otherwise `search` would be read as an id.

Search parameters: `name`, `venue`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice`, `page`,
`limit`. All are optional and combinable. Text matching is partial and case-insensitive. Ranges are
inclusive. A reversed range returns `400`. Search returns upcoming events only.

### 6.3 Example calls

Register, then log in:

```bash
curl -s -X POST http://127.0.0.1:4000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Asha","email":"asha@example.com","password":"secret-password"}'

curl -s -X POST http://127.0.0.1:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"asha@example.com","password":"secret-password"}'
```

Create an event as the admin, then book two tickets as a user:

```bash
curl -s -X POST http://127.0.0.1:4000/api/events \
  -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
  -d '{"code":"PS-001","name":"Fusion Night","venue":"Hall A","category":"concert","startsAt":"2027-01-10T18:30:00.000Z","ticketPrice":1500,"seatsAvailable":50}'

curl -s -X POST http://127.0.0.1:4000/api/events/<eventId>/book \
  -H "Authorization: Bearer $USER_TOKEN" -H "Content-Type: application/json" \
  -d '{"tickets":2}'
```

In PowerShell 5.1, use `Invoke-WebRequest` and read `$_.ErrorDetails.Message` on a failure. The full
PowerShell helper is in [docs/manual-testing.md](docs/manual-testing.md) section C.

### 6.4 Error codes

| Code | Status | When it appears |
| --- | --- | --- |
| `VALIDATION_ERROR` | 400 | Bad body, query, params or a malformed id |
| `UNAUTHENTICATED` | 401 | Missing, empty, invalid or expired token |
| `INVALID_CREDENTIALS` | 401 | Wrong email or password |
| `FORBIDDEN` | 403 | Normal user on an admin route, not the booking owner, blocked origin |
| `NOT_FOUND` / `EVENT_NOT_FOUND` | 404 | Unknown event or route |
| `EMAIL_TAKEN` | 409 | Email already registered |
| `DUPLICATE_EVENT_CODE` | 409 | Event code already exists |
| `INSUFFICIENT_SEATS` | 409 | Fewer seats than tickets |
| `EVENT_STARTED` | 409 | Booking or cancelling after `startsAt` |
| `ALREADY_CANCELLED` | 409 | Second cancel of the same booking |
| `EVENT_HAS_BOOKINGS` | 409 | Delete while a confirmed booking exists |
| `SEAT_LIMIT_EXCEEDED` | 409 | Add-seats would pass 100,000 |
| `PAYLOAD_TOO_LARGE` | 413 | Body above 16 kB |
| `RATE_LIMITED` | 429 | More auth requests than `AUTH_RATE_LIMIT_MAX` in 15 minutes: 20 by default, 100 on the live site |
| `INTERNAL_ERROR` | 500 | Anything unexpected; the stack is hidden |

### 6.5 Where each endpoint is proved

Every row points to the manual steps and to the automated test file that covers it.

| Endpoint | Manual proof | Automated proof |
| --- | --- | --- |
| `POST /api/auth/register` | [D](docs/manual-testing.md#d-auth-what-passes-and-what-fails) | `backend/tests/integration/auth.test.ts` |
| `POST /api/auth/login` | [D](docs/manual-testing.md#d-auth-what-passes-and-what-fails) | `backend/tests/integration/auth.test.ts` |
| `POST /api/events` | [E](docs/manual-testing.md#e-events-the-5-endpoints-and-how-they-are-protected) | `backend/tests/integration/events.test.ts` |
| `GET /api/events` | [E](docs/manual-testing.md#e-events-the-5-endpoints-and-how-they-are-protected) | `backend/tests/integration/events.test.ts` |
| `GET /api/events/search` | [E](docs/manual-testing.md#e-events-the-5-endpoints-and-how-they-are-protected) | `backend/tests/integration/search.test.ts` |
| `PUT /api/events/:id` | [E](docs/manual-testing.md#e-events-the-5-endpoints-and-how-they-are-protected) | `backend/tests/integration/events.test.ts` |
| `DELETE /api/events/:id` | [E](docs/manual-testing.md#e-events-the-5-endpoints-and-how-they-are-protected) | `backend/tests/integration/events.test.ts` |
| `POST /api/events/:id/book` | [F](docs/manual-testing.md#f-bookings-the-4-endpoints) | `backend/tests/integration/bookings.test.ts` |
| `POST /api/events/:id/add-seats` | [E](docs/manual-testing.md#e-events-the-5-endpoints-and-how-they-are-protected) | `backend/tests/integration/events.test.ts` |
| `GET /api/bookings/me` | [F](docs/manual-testing.md#f-bookings-the-4-endpoints) | `backend/tests/integration/bookings.test.ts` |
| `POST /api/bookings/:id/cancel` | [F](docs/manual-testing.md#f-bookings-the-4-endpoints) | `backend/tests/integration/cancellation.test.ts` |
| Business rules and races | [G](docs/manual-testing.md#g-the-5-business-rules) | `backend/tests/integration/edge-cases.test.ts` |

## 7. Money, dates and limits

| Topic | Rule |
| --- | --- |
| Money | Stored as integer paise. Example: ₹1,500 is `150000`. The presenter divides by 100. |
| Price cap | ₹10,00,000 per ticket. |
| Tickets per booking | 1 to 10,000. Numbers are not coerced, so `"2"`, `1.5`, `0` and `-1` fail. |
| Seats per event | Up to 100,000 at create and at add-seats. |
| Dates | ISO 8601 with a timezone, stored in UTC. `startsAt > now` means "upcoming" and "not started". |
| Names and codes | Length limits in `event.schema.ts`; codes are trimmed and uppercased. |
| Passwords | 8 or more characters, at most 72 bytes, because bcrypt ignores the rest. |

## 8. Deployment

The app runs in two setups. The code is the same; only the settings and the database change.

| Part | On your computer | On the live site |
| --- | --- | --- |
| Frontend | Vite dev server, `http://127.0.0.1:5173` | Netlify CDN, `https://incubyte-ticket-booking-system.netlify.app` |
| API | Express, `http://127.0.0.1:4000` | Render, `https://incubyte-ticket-booking-backend.onrender.com` |
| Database | MongoDB 7 in Docker, replica set `rs0` | MongoDB Atlas M0, database `event_tickets` |
| `/api` path | Vite proxy to port 4000 | Netlify rewrite to the Render host |

### 8.1 Live links

| What | Where |
| --- | --- |
| App | <https://incubyte-ticket-booking-system.netlify.app> |
| API base | <https://incubyte-ticket-booking-backend.onrender.com/api> |
| API reachability | `GET https://incubyte-ticket-booking-backend.onrender.com/api/events` answers `401 UNAUTHENTICATED` without a token. This shows the route, the proxy and the API process answer. It does not read the database; the authenticated calls in section 11.6 do that |
| Repository | <https://github.com/Poorna-Sai-Sriharsha/Incubyte-Ticket-Booking-System> |

The two databases hold separate data. They are not synced. The Docker volume keeps the local events,
users and bookings. The live site reads and writes the Atlas copy.

### 8.2 Settings on each host

Render, with root directory `backend`:

| Setting | Value |
| --- | --- |
| Build Command | `npm install --include=dev` |
| Start Command | `npm start` |
| `NODE_ENV` | `production` |
| `MONGODB_URI` | Atlas SRV string with database `event_tickets` |
| `JWT_SECRET` | 32 or more random characters |
| `JWT_EXPIRES_IN` | `1h` |
| `CORS_ORIGINS` | The Netlify origin, and the custom domain if you add one |
| `AUTH_RATE_LIMIT_MAX` | `100` |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The values for `npm run seed:admin` |

`--include=dev` matters, because `npm start` runs `tsx` and `tsx` is a dev dependency. Do not set
`PORT`; Render sets it. `AUTH_RATE_LIMIT_MAX` defaults to 20; the live site raises it to 100 because
the manual checks and the demo need more attempts from one IP. `src/server.ts` listens on `0.0.0.0`
and reads `PORT`, and `app.ts` trusts one proxy hop in production so the rate limiter counts the real
client.

Netlify, with base directory `frontend`. `frontend/netlify.toml` holds the build command, the Node
version, the `/api/*` rewrite and the single-page fallback.

### 8.3 Why the API sits behind a Netlify rewrite

`frontend/src/api/client.ts` calls `/api` on its own origin. In development the Vite proxy forwards
that path. On Netlify the rewrite forwards it to Render with status 200. The browser makes no
cross-origin request, so it needs no CORS preflight. `CORS_ORIGINS` stays set for direct calls and
for tools such as curl.

### 8.4 The database on each side

`MONGODB_URI` is the only setting that moves the app between the two databases.

```dotenv
# Local Docker, replica set rs0
MONGODB_URI=mongodb://127.0.0.1:27017/event_tickets?replicaSet=rs0

# Live, Atlas
MONGODB_URI=mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/event_tickets?retryWrites=true&w=majority
```

Atlas is a replica set, so transactions work there too. A new database needs its admin once: put the
Atlas URI in `backend/.env`, set the same `ADMIN_*` values as Render, and run `npm run seed:admin`.
An existing live database already holds that account, so you do not seed it again. A second run is
safe: it updates the same account and never creates a duplicate.

### 8.5 Free-plan behaviour

- Render stops the API after 15 quiet minutes. The first request after that waits for the service to
  start, which can take about 50 seconds. A browser can report a network error on a slow start; a
  retry then succeeds.
- The auth rate limit is per process. With one instance it is accurate.
- Atlas M0 gives 512 MB. The IP access list needs `0.0.0.0/0`, because Render has no fixed outgoing
  IP on the free plan.

### 8.6 Checklist for a new deploy or a redeploy

1. Start the local database with `docker compose up -d`, or point `MONGODB_URI` at Atlas.
2. Set the Render settings above and deploy.
3. Run `npm run seed:admin` against the live database.
4. Check that `GET /api/events` answers `401` on the live API.
5. Deploy Netlify from `frontend`, then register, book and cancel on the live site.

## 9. Setup and run locally

Run each command block in its own terminal, from the repository root. Requirements: Node.js
22.22.2+ in the 22.x line, 24.15.0+ in the 24.x line, or 26.0+ (developed with 26.14.0); npm; Docker.
The lockfile engines range is `^22.22.2 || ^24.15.0 || >=26`. Node 20 does not work with the
installed tools.

Never include `backend/.env` in a submission ZIP. It is ignored by Git, and only `.env.example`
belongs in the archive.

### 9.1 MongoDB

```bash
docker compose up -d
```

This starts `event-ticket-mongo` on `127.0.0.1:27017`, database `event_tickets`, with a named volume.
A one-shot `mongo-init` container starts the single-node replica set `rs0`. Transactions need a
replica set, so the app never uses a plain standalone database.

Check it:

```bash
docker ps --filter name=event-ticket-mongo
docker exec event-ticket-mongo mongosh --quiet --eval "rs.status().ok"
```

`1` means the replica set is healthy.

### 9.2 Backend

```bash
cd backend
cp .env.example .env        # then set JWT_SECRET and ADMIN_PASSWORD
npm install
npm run seed:admin          # creates the admin from ADMIN_* in .env
npm run dev                 # http://127.0.0.1:4000
```

Environment variables:

| Name | Purpose |
| --- | --- |
| `NODE_ENV` | `development`, `test` or `production` |
| `PORT` | API port, default 4000 |
| `MONGODB_URI` | Connection string. Local Docker needs `replicaSet=rs0`; Atlas uses `mongodb+srv`. See [section 8.4](#84-the-database-on-each-side) |
| `JWT_SECRET` | At least 32 characters. Empty in the example, and the app refuses to start until it is set |
| `JWT_EXPIRES_IN` | Token lifetime, default `1h` |
| `CORS_ORIGINS` | Comma-separated allow-list; the example allows `localhost` and `127.0.0.1` on port 5173 |
| `AUTH_RATE_LIMIT_MAX` | Auth requests per 15 minutes per IP, default 20 |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used by `npm run seed:admin` only. The password is empty in the example, so the seed refuses it |

`dotenv` does not override variables that already exist in the shell. In PowerShell, do this before
`npm run dev`:

```powershell
$env:PORT = "4000"
```

### 9.3 Frontend

```bash
cd frontend
npm install
npm run dev                 # http://127.0.0.1:5173
```

The dev server proxies `/api` to `127.0.0.1:4000`. Production build:
`npm run build && npm run preview`. The preview server on `127.0.0.1:4173` proxies `/api` the same
way.

### 9.4 Accounts

| Account | How it is made | Use |
| --- | --- | --- |
| Admin | `npm run seed:admin`, then sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD` | Create and manage events |
| Normal user | Register in the app or with `POST /api/auth/register` | Book and cancel tickets |

### 9.5 Ports

| Port | Process | URL |
| --- | --- | --- |
| 5173 | Vite dev server | http://127.0.0.1:5173 |
| 4000 | Express API | http://127.0.0.1:4000/api |
| 4173 | Vite preview (optional) | http://127.0.0.1:4173 |
| 27017 | MongoDB | mongodb://127.0.0.1:27017 |

### 9.6 Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| The API exits at once and prints `Invalid environment configuration` | `JWT_SECRET` is missing or shorter than 32 characters. Set it in `backend/.env`. |
| `npm run seed:admin` refuses the password | `ADMIN_PASSWORD` is empty. Set a real password in `backend/.env`. |
| Requests reach the wrong port | Your shell already sets `PORT`. Run `$env:PORT = "4000"` first. |
| `401 UNAUTHENTICATED` in PowerShell | Your token variable is empty. Log in again and copy `data.token`. See the note in [docs/manual-testing.md](docs/manual-testing.md#e-events-the-5-endpoints-and-how-they-are-protected). |
| `Transactions are not supported` | MongoDB runs without a replica set. Run `docker compose up -d` again and check `rs.status().ok`. |
| `429` on login during repeated runs | The limit is 20 per 15 minutes locally and 100 on the live site. Wait for the window, or raise `AUTH_RATE_LIMIT_MAX`. |
| CORS error from `127.0.0.1` | Add the origin to `CORS_ORIGINS`, then restart the API. |

## 10. Project structure

```text
.
├── backend/
│   ├── src/
│   │   ├── config/env.ts            validated settings; the app refuses a bad config
│   │   ├── middleware/              authenticate, requireAdmin, validate, errorHandler, rateLimit
│   │   ├── modules/
│   │   │   ├── auth/                register, login, user model, seed, password, token
│   │   │   ├── events/              CRUD, search, add seats
│   │   │   └── bookings/            book, list mine, cancel
│   │   ├── shared/                  errors, clock, money, regex, transaction
│   │   ├── app.ts                   builds services and the Express app
│   │   ├── server.ts                connects to MongoDB and listens
│   │   └── seed-admin.ts            CLI seed
│   └── tests/
│       ├── unit/                    services with fake repositories and a fixed clock
│       ├── integration/             HTTP tests on a real MongoDB engine
│       └── setup/, support/         test database, API helper
├── frontend/
│   └── src/
│       ├── api/                     client, endpoints, types
│       ├── auth/                    AuthContext, ProtectedRoute
│       ├── components/              Button, Dialog, Field, StatePanel, Toaster
│       ├── features/                events, bookings, admin dialogs and cards
│       ├── pages/                   Dashboard, MyBookings, Admin, Login, Register + tests
│       └── test/                    MSW server, fixtures, render helper
├── docs/
│   ├── AI-USAGE.md                  the full AI usage record
│   ├── manual-testing.md            A to L: data, stack, 106 API checks, UI, Docker, tests
│   ├── test-report.md               automated suites, coverage, recorded runs
│   ├── e2e-verification.md          43 API checks against the running stack
│   ├── browser-verification.md      31 Chromium checks with Playwright
│   ├── requirements-traceability.md 63 requirements mapped to files, tests and proofs
│   └── screenshots/                 20 PNG files
├── prompts/
│   ├── 01-master-prompt.md          the build prompt
│   └── 02-verification-prompts.md   the review prompts
├── scripts/
│   ├── verify-e2e.mjs               API + MongoDB + SPA check
│   └── browser-verify.mjs           Playwright run, writes the screenshots
├── docker-compose.yml               MongoDB 7 with replSet rs0 and a volume
└── README.md                        this file
```

## 11. Testing and verification

The counts below measure different things. Do not add them together. The full records are in the
linked files.

### 11.1 Automated tests and coverage

Run these from the repository root. They work in Bash, zsh, Git Bash and PowerShell 7.

```bash
cd backend
npm test                    # 131 tests in 14 files
npm run test:coverage
npm run typecheck
npm run lint

cd ../frontend
npm test                    # 30 tests in 7 files
npm run test:coverage
npm run typecheck
npm run lint
npm run build
```

Recorded results: backend **131 tests passed**; frontend **30 tests passed**; typecheck, lint and the
production build were clean (88 modules, about 328 kB of JavaScript). What each suite covers is listed
in [docs/test-report.md](docs/test-report.md).

| Suite | Statements | Branches | Functions | Lines | Target |
| --- | ---: | ---: | ---: | ---: | --- |
| Backend | 94.51% | 87.41% | 99.14% | 97.82% | 90% lines |
| Frontend | 87.5% | 74.34% | 79.75% | 88.54% | 80% lines |

Open `backend/coverage/index.html` or `frontend/coverage/index.html` after `npm run test:coverage`.
The uncovered backend lines are the duplicate-key catch bodies and one rate-limit branch.

### 11.2 API end-to-end check

Start MongoDB, the API and the SPA first. Then, from the repository root:

```bash
node scripts/verify-e2e.mjs > docs/e2e-verification.md
```

The script uses the real API and the real database. It registers a user, signs in as the admin,
creates an event, books, cancels, and tries the forbidden and invalid cases. The recorded run passed
**43 of 43 checks**; see [docs/e2e-verification.md](docs/e2e-verification.md).

### 11.3 Browser check

```bash
npm install --no-save playwright
npx playwright install chromium
node scripts/browser-verify.mjs
```

This drives Chromium through both roles and writes the 20 screenshots. The recorded run passed
**31 of 31 checks**; see [docs/browser-verification.md](docs/browser-verification.md). The auth
routes are rate limited, so restart the API before a second run in a short window.

The scripts sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`. If you changed them, set them first.
Bash or zsh: `ADMIN_PASSWORD='...'`. PowerShell: `$env:ADMIN_PASSWORD='...'`.

### 11.4 Manual testing

I tested the app by hand myself. The guide is [docs/manual-testing.md](docs/manual-testing.md). It
works in Windows PowerShell 5.1, not Git Bash, and it uses `Invoke-WebRequest`.

| Section | What it shows |
| --- | --- |
| A | Where MongoDB stores the data, and how to look inside it |
| B | How to start MongoDB, the API and the SPA |
| C | The two accounts and the request helper |
| D | Auth: what passes and what fails |
| E | The events endpoints and their protection |
| F | The bookings endpoints |
| G | The five business rules, including the races |
| H | The dashboards, by hand |
| I | Docker health and persistence after a restart |
| J | Deployment configuration and notes |
| K | What the run showed, the corrections found, and the cleanup steps |
| L | Automated tests and coverage |

The documented manual run matched **106 of 106 checks** in sections B to I. That number covers API
responses and Docker output. It does not cover the browser dashboards or the automated suites.
Section K lists the problems found while the guide was checked, and their fixes.

### 11.5 Results at a glance

| Check | Command | Result |
| --- | --- | --- |
| Backend tests | `npm test` in `backend` | 131 passed |
| Backend coverage | `npm run test:coverage` | 94.51 / 87.41 / 99.14 / 97.82 |
| Backend typecheck | `npm run typecheck` | clean |
| Backend lint | `npm run lint` | clean |
| Frontend tests | `npm test` in `frontend` | 30 passed |
| Frontend coverage | `npm run test:coverage` | 87.5 / 74.34 / 79.75 / 88.54 |
| Frontend typecheck | `npm run typecheck` | clean |
| Frontend lint | `npm run lint` | clean |
| Frontend build | `npm run build` | success |
| API end-to-end | `node scripts/verify-e2e.mjs` | 43 of 43 |
| Browser | `node scripts/browser-verify.mjs` | 31 of 31 |
| Manual API and Docker | guide sections B to I | 106 of 106 |
| MongoDB restart | stop and start the container | counts and API unchanged |
| Live deployment | scripted calls to the Netlify URL | 15 of 15 |

### 11.6 Live deployment verification

The production app runs on Netlify, forwards `/api` to Render, and stores data in MongoDB Atlas. These
recorded calls went to `https://incubyte-ticket-booking-system.netlify.app`, so each one passed through
the Netlify rewrite to Render and then to Atlas.

| Step | Result |
| --- | --- |
| Register a new user | `201` |
| Sign in | `200`, token returned |
| List events | `200`, 15 events |
| Book 2 tickets | `201`, status `confirmed` |
| My bookings | `200`, total 1 |
| Cancel the booking | `200`, status `cancelled` |
| Sign in with a wrong password | `401 INVALID_CREDENTIALS` |
| Sign in as admin | `200`, role `admin` |
| Admin creates an event | `201` |
| Admin edits the event | `200` |
| Admin adds seats | `200` |
| Admin deletes the event | `204` |
| Normal user tries to delete an event | `403 FORBIDDEN` |
| Request without a token | `401 UNAUTHENTICATED` |
| Register page | `200` |

Temporary test accounts and test bookings were removed after the run. The live database kept its
existing records, and its counts returned to the values they had before the run. The live admin
credentials are managed in the Render environment and are not stored in this repository.

## 12. Screenshots

Captured in Chromium with Playwright. The browser run creates the events and bookings that the
screens show, so the images stay reproducible. The full run is in
[docs/browser-verification.md](docs/browser-verification.md).

**Sign in and registration**

| Sign in | Server error on sign in |
| --- | --- |
| ![Sign in](docs/screenshots/01-sign-in.png) | ![Sign in error](docs/screenshots/02-sign-in-error.png) |

| Register, filled form | Duplicate email |
| --- | --- |
| ![Register](docs/screenshots/03-register.png) | ![Duplicate email](docs/screenshots/04-register-duplicate.png) |

**Admin flow**

| Add an event | Events list |
| --- | --- |
| ![Add event](docs/screenshots/05-admin-add-event.png) | ![Events list](docs/screenshots/06-admin-events.png) |

| Edit an event | Add seats |
| --- | --- |
| ![Edit event](docs/screenshots/07-admin-edit-event.png) | ![Add seats](docs/screenshots/08-admin-add-seats.png) |

| Delete confirmation | Delete refused with bookings |
| --- | --- |
| ![Delete confirm](docs/screenshots/09-admin-delete-confirm.png) | ![Delete blocked](docs/screenshots/16-admin-delete-blocked.png) |

**Customer flow**

![Dashboard with upcoming events](docs/screenshots/10-dashboard.png)

| Filter applied | Booking dialog with the total |
| --- | --- |
| ![Filters](docs/screenshots/11-filters.png) | ![Booking dialog](docs/screenshots/12-booking-dialog.png) |

| Toast after booking | My bookings |
| --- | --- |
| ![Booking toast](docs/screenshots/13-booking-toast.png) | ![My bookings](docs/screenshots/14-my-bookings.png) |

![Toast after cancelling](docs/screenshots/15-cancel-toast.png)

**Responsive layout**

| 768 px | 375 px |
| --- | --- |
| ![Tablet dashboard](docs/screenshots/19-tablet-dashboard.png) | ![Mobile dashboard](docs/screenshots/17-mobile-dashboard.png) |

| Booking on 375 px | 320 px |
| --- | --- |
| ![Mobile booking](docs/screenshots/18-mobile-booking.png) | ![320 px](docs/screenshots/20-mobile-320.png) |

## 13. Requirements traceability

[docs/requirements-traceability.md](docs/requirements-traceability.md) maps 63 identified
requirements to the code that implements each one, the test that covers it, and the proof in `docs/`.
The original assessment PDF is not in the repository, so these 63 points are a breakdown of the
assessment instructions and the prompts in `prompts/`, not a line-by-line copy of the PDF. The file
also has a verification section and an honest list of gaps.

Use it when you want to check one requirement. Use this README when you want to understand the app.

## 14. Prompts and AI records

| File | What it holds |
| --- | --- |
| [prompts/01-master-prompt.md](prompts/01-master-prompt.md) | The full build prompt: stack, TDD process, decisions, architecture, API contract, phases |
| [prompts/02-verification-prompts.md](prompts/02-verification-prompts.md) | The review prompts, with no expected results inside them |
| [docs/AI-USAGE.md](docs/AI-USAGE.md) | The full record of how I used the tools, the review findings, the decisions and my reflection |

The prompt files keep the build and verification instructions I used, based on the records I have.
They are rewritten prompt records, not byte-for-byte exports of the original conversations. The
repository does not contain complete original exports of every session;
[docs/AI-USAGE.md](docs/AI-USAGE.md) says so.

## 15. My AI Usage

I used three AI tools: Freebuff (built almost the whole app from my master prompt, phase by phase),
Claude (helped me plan and write the master prompt, then reviewed the finished repository) and
ChatGPT (independent reviews). I chose the stack, reviewed every phase, kept the real Git history
with AI co-author trailers, and tested the endpoints and the app by hand myself.

Reflection: AI made the build much faster, but its output needs checking. It found real bugs for me
to fix, and I did not follow TDD perfectly everywhere, which I documented instead of hiding.

Full details, manual testing and chat history: [docs/AI-USAGE.md](docs/AI-USAGE.md) and the
[prompts/](prompts/) folder.

The short version of the work split:

| Tool | Role |
| --- | --- |
| Freebuff | Built the app phase by phase: backend, frontend, tests, scripts, docs, commits |
| Claude | Planned the app and the master prompt; reviewed the finished repository |
| ChatGPT | Independent reviews of the finished app |

Each review finding was checked before any change: the problem was reproduced or the code was read,
and findings outside the assessment scope were left alone. For example, the reviews found that the
dashboard stopped at 50 events, that My Bookings showed stale event details, that date filters used
UTC days, and that the previous user's data could stay in the query cache after a sign-out. All four
are fixed and covered by tests.

## 16. Assumptions and trade-offs

- Every events and bookings endpoint needs a valid JWT. The server loads the account on each request,
  so a deleted user or a changed role takes effect at once.
- Registration always creates a normal user and rejects a `role` field. The admin comes from the seed
  script.
- Event codes are trimmed and uppercased, with a unique index. Parallel duplicate creates return
  `409` because the index is the real guard.
- `PUT /api/events/:id` never accepts `seatsAvailable`. Seats change only through booking, cancel and
  add-seats, which prevents lost updates.
- Booking runs one conditional update and the insert in one transaction, with retries for transient
  errors.
- Cancellation uses the event's current start time, not the snapshot, and flips the status with a
  conditional update before returning the seats.
- A deleted event keeps its cancelled bookings readable through the snapshot.
- Search returns upcoming events only. Lists return every upcoming event by default, with optional
  `page` and `limit` (max 100).
- Tickets per booking are capped at 10,000, prices at ₹10,00,000, and text fields have length limits.
- The 100,000 seat limit is checked on create and add-seats, not stored as a total capacity, so
  availability can pass it after a cancellation.
- Passwords are limited to 72 bytes, because bcrypt ignores later bytes.
- The JWT lives in `sessionStorage`, which JavaScript can read. An httpOnly cookie would need CSRF
  protection. This keeps the API usable by a separate SPA host.
- The auth rate limit is per process. The live site runs one instance, so the count is accurate.
  More instances would need a shared store.
- Login compares against bcrypt only when the account exists, so timing differs slightly. The error
  message is the same.
- No idempotency keys: a retried booking makes a second booking. The kata does not need them.
- No queues, caches or microservices. For scale: an outbox for email, Redis for rate limits and
  caching, and read replicas for search.

Built with Node.js, Express, MongoDB, React and Vite. Tests first where the history shows it.
