# Test report

Generated from real local runs on 2026-12-10, on the project at `C:\Users\perin\Incubyte`.

## Commands

```bash
cd backend && npm run typecheck && npm run lint && npm test
cd frontend && npm run typecheck && npm run lint && npm test && npm run build
node scripts/verify-e2e.mjs        # API + SPA + Docker MongoDB
node scripts/browser-verify.mjs    # Chromium via Playwright
```

## Results

| Check | Result |
| --- | --- |
| Backend type-check (`tsc --noEmit`) | pass, exit 0 |
| Backend lint (ESLint) | pass, exit 0 |
| Backend tests (Vitest, 12 files) | **105 passed** |
| Frontend type-check | pass, exit 0 |
| Frontend lint | pass, exit 0 |
| Frontend tests (Vitest, 6 files) | **20 passed** |
| Frontend production build | pass, 327 kB JS / 22 kB CSS |
| `npm audit` backend | 0 vulnerabilities |
| `npm audit` frontend | 0 vulnerabilities |
| API end-to-end, 43 checks | 43 passed |
| Browser end-to-end, 28 checks | 28 passed |
| MongoDB persistence after container restart | events 3 → 3, bookings 2 → 2, users 13 → 13; API 200 |

## Coverage (from this run)

| Suite | Lines | Statements | Branches | Functions |
| --- | --- | --- | --- | --- |
| Backend (target 90% lines) | 96.4% | 92.9% | 82.7% | 99.1% |
| Frontend (target 80% lines) | 85.2% | 70.5% | 79.3% | 86.4% |

The three services (auth, events, bookings) are at 100% lines.

## Test suites

Backend:

- `tests/integration/auth.test.ts` — registration, duplicate email, login, token guards, rate limit.
- `tests/integration/events.test.ts` — create, list, update, delete, add seats, roles, validation.
- `tests/integration/search.test.ts` — filters, ranges, combinations, escaping, upcoming only.
- `tests/integration/bookings.test.ts` — ticket rules, sold out, started events, price snapshot,
  20 parallel bookings for 5 seats, failed insert rolls back seats.
- `tests/integration/cancellation.test.ts` — owner only, before start, once, seats returned,
  parallel cancels, history after deletion.
- `tests/integration/error-handler.test.ts` — shared error shape, hidden stack traces, 404 route.
- `tests/unit/*` — environment validation, money, both services with fake repositories and a fixed
  clock, admin seed, auth service.

Frontend:

- `src/pages/auth.test.tsx` — sign in, wrong credentials, duplicate email field error, stored token
  on the first request after a reload.
- `src/pages/dashboard.test.tsx` — sold out and started disabled states, running total, booking,
  Escape closes the dialog and returns focus.
- `src/pages/bookings.test.tsx` — Cancel only where `canCancel` is true, cancel toast.
- `src/pages/admin.test.tsx` — admin area hidden from a normal user, shown to an admin, signed-out
  redirect.
- `src/pages/admin-actions.test.tsx` — add, edit, add seats, delete with confirmation.
- `src/pages/filters.test.tsx` — debounced search kept in the URL, date filters sent as ISO
timestamps, empty state.

## Recorded runs

- API end-to-end: [e2e-verification.md](./e2e-verification.md)
- Browser: [browser-verification.md](./browser-verification.md)
- Screenshots: [screenshots/](./screenshots/)
