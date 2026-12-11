# Test report

Generated from real local runs on 2026-12-10, on the project at `C:\Users\perin\Incubyte`.

## Commands

Run each block in its own directory, starting at the repository root. The `cd` commands are
relative to the root, so use a new terminal (or run the blocks one after another, not side by side).

```bash
(cd backend && npm run typecheck && npm run lint && npm test)
(cd frontend && npm run typecheck && npm run lint && npm test && npm run build)
node scripts/verify-e2e.mjs        # API + SPA + MongoDB
node scripts/browser-verify.mjs    # Chromium via Playwright
```

## Results

| Check | Result |
| --- | --- |
| Backend type-check (`tsc --noEmit`) | pass, exit 0 |
| Backend lint (ESLint) | pass, exit 0 |
| Backend tests (Vitest, 14 files) | **128 passed** |
| Frontend type-check | pass, exit 0 |
| Frontend lint | pass, exit 0 |
| Frontend tests (Vitest, 7 files) | **29 passed** |
| Frontend production build | pass |
| `npm audit` backend | 0 vulnerabilities |
| `npm audit` frontend | 0 vulnerabilities |
| API end-to-end, 43 checks | 43 passed |
| Browser end-to-end, 29 checks | 29 passed |
| MongoDB persistence after container restart | events 2 → 2, bookings 2 → 2, users 31 → 31; API 200 |

## Coverage (from this run)

| Suite | Lines | Statements | Branches | Functions |
| --- | --- | --- | --- | --- |
| Backend (target 90% lines) | 97.8% | 94.5% | 87.2% | 99.1% |
| Frontend (target 80% lines) | 88.4% | 87.4% | 74.3% | 79.9% |

The three services (auth, events, bookings) are at 100% lines.

## Test suites

Backend:

- `tests/integration/auth.test.ts` — registration, duplicate email, login, the 72-byte password
  limit, token guards, rate limit.
- `tests/integration/events.test.ts` — create, list, update, delete, add seats, the 100,000 seat cap,
  roles, validation.
- `tests/integration/search.test.ts` — filters, ranges, combinations, escaping, upcoming only.
- `tests/integration/bookings.test.ts` — ticket rules, sold out, price snapshot, live event details,
  20 parallel bookings for 5 seats, failed insert rolls back seats.
- `tests/integration/cancellation.test.ts` — owner only, before start, once, seats returned,
  parallel cancels, history after deletion.
- `tests/integration/edge-cases.test.ts` — bad JWT algorithm, deleted user, malformed JSON, 100
  parallel creations, duplicate-code race, delete against booking, price update against booking,
  parallel seat additions at the cap, last seat race, parallel cancels.
- `tests/integration/error-handler.test.ts` — shared error shape, hidden stack traces, 404 route,
  413 for a large body, 403 for a bad origin.
- `tests/unit/*` — environment validation, money, both services with fake repositories and a fixed
  clock, admin seed (including the 72-byte limit), auth service, the transaction wrapper.

Frontend:

- `src/pages/auth.test.tsx` — sign in, wrong credentials, duplicate email field error, stored token
  on the first request after a reload.
- `src/pages/dashboard.test.tsx` — sold out and started disabled states, running total, booking,
  every upcoming event (more than 50), ticket label association, Escape closes the dialog.
- `src/pages/bookings.test.tsx` — Cancel only where `canCancel` is true, cancel toast.
- `src/pages/admin.test.tsx` — admin area hidden from a normal user, shown to an admin, signed-out
  redirect.
- `src/pages/admin-actions.test.tsx` — add, edit, add seats, delete with confirmation.
- `src/pages/filters.test.tsx` — debounced search kept in the URL, local-day date filters, the Events
  link clears the form, empty state.
- `src/pages/extra.test.tsx` — 120 events, 413 and 500 error states, one request on a double click,
  keyboard dialog with focus kept, session isolation after a user switch.

## Recorded runs

- API end-to-end: [e2e-verification.md](./e2e-verification.md)
- Browser: [browser-verification.md](./browser-verification.md)
- Screenshots: [screenshots/](./screenshots/)
