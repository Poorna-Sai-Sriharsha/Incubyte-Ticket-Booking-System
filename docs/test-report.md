# Test report

Generated from a real local run on 2026-12-10.

## Commands

```bash
cd backend && npm test     # Vitest + Supertest + mongodb-memory-server replica set
cd frontend && npm test    # Vitest + React Testing Library + MSW
```

Results: backend 105 tests passing, frontend 18 tests passing.

## Coverage

| Suite | Lines | Statements | Branches | Functions |
| --- | --- | --- | --- | --- |
| Backend (target 90% lines) | 96.4% | 92.8% | 82.7% | 99.1% |
| Frontend (target 80% lines) | 86.7% | 85.5% | 70.9% | 78.5% |

Services (auth, events, bookings) are at 100% lines.

## End-to-end

The API, SPA and Docker MongoDB replica set ran together with no mocks. See [e2e-verification.md](./e2e-verification.md): 43 of 43 checks passed.
