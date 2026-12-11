# ADR 0002 — Basic score verification only

- Status: accepted for the one-day build, with follow-up required
- Owner: D4 (Matthew), reviewed with D2
- Date: 2026-12-11

## Context

The PRD requires the server to be the authority for scores and to mark a score
`pending` before it is `verified`. Full replay verification needs a pinned action
format, PRNG test vectors, a deterministic simulation and a shared ruleset — work
that spans D1/D2/D4 and is too large for the event build.

## Decision

Every `POST /api/scores`:

1. Is owned by the caller and belongs to an **active** session.
2. Is stored as `pending` first.
3. Receives basic checks:
   - `heightM` finite, ≥ `score.minHeightM`, ≤ ruleset `maxHeightM`.
   - `lastActionSeq` ≤ the session's `acceptedThroughSeq`.
   - `heightM` ≤ `acceptedThroughSeq × score.maxHeightMPerAcceptedAction`.
4. Becomes `rejected` with a `rejectionCode`, or `verified` when the checks pass.
5. On verification, updates the player's verified personal best if higher.

Only `verified` scores are read by the leaderboard.

## Consequences

- Checked-in clients cannot submit impossible heights without an accepted action
  log, and obviously inflated values are rejected.
- This is **not** anti-cheat. A crafted client could still submit a plausible but
  false height. Replay verification, stronger action schemas and server-side
  simulation remain required before competitive rewards are public.
- The rules and thresholds live in the shared ruleset, so they can be tuned
  without changing routes.
