# ADR 0003 — Leaderboard ranking and rolling 24-hour window

- Status: accepted for v1
- Owner: D4 (Matthew)
- Date: 2026-12-11

## Context

The PRD recommends a sliding 24-hour competition and requires one active score per
player, fallback to the next valid score when the best expires, and a stable tie
break. The contract fixes ordering as height descending, `achievedAt` ascending,
then `userId` ascending.

## Decision

- Load verified scores for the ruleset inside the requested window
  (`achievedAt > serverNow - 24h` for `24h`, no bound for `all_time`).
- Group by `userId` and keep the best score using the contract ordering.
- Assign `rank` after sorting the same way, so pagination and `leaderboard/me`
  agree.
- Encode the pagination offset in an opaque base64url cursor.
- Return `scoreHeightM` from the score, and `currentHeightM` /
  `activeChunkIndex` from the latest snapshot (0 / null when absent).
- `scoreAchievedAt` is the server time the score was first accepted, not a client
  timestamp.

## Consequences

- Expired best scores fall back automatically because grouping happens after the
  window filter.
- Ranking is deterministic across pagination.
- The v1 implementation loads all verified scores for the ruleset and ranks in
  memory. That is fine for the event scale; a large production dataset needs a
  SQL/materialised ranking and Redis caching.
- During pagination the list can shift when new scores arrive; clients should
  refresh rather than assume a stable snapshot.
