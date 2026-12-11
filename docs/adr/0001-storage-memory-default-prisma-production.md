# ADR 0001 — Storage: memory by default, Prisma/PostgreSQL for production

- Status: accepted for the one-day build
- Owner: D4 (Matthew)
- Date: 2026-12-11

## Context

The contract requires PostgreSQL, Prisma and Redis. The event build must also run
on a machine with no Docker, no PostgreSQL and no Redis (the development machine
used for this task has none of them). A backend that cannot be started or tested
is not useful for the team.

## Decision

- Define a single `Store` port (`server/src/store/types.ts`).
- Ship two adapters:
  - `MemoryStore` — default (`STORE=memory`), zero setup, used by tests and the
    demo. Data is lost on restart.
  - `PrismaStore` — production (`STORE=prisma`), PostgreSQL via Prisma, with the
    schema, SQL migration and seed in `server/prisma/`.
- Keep Redis out of the runtime path for v1. `docker-compose.yml` includes Redis
  so the production shape is ready; rate limiting is in-memory for now.

## Consequences

- `npm run dev` works immediately; the team can integrate against a real API.
- Production persistence is wired but its integration test only runs when
  `DATABASE_URL` is provided.
- Redis-backed rate limiting and leaderboard caching remain follow-up work before
  a public launch.
- No service imports Prisma or memory specifics; swapping adapters is a config
  change.
