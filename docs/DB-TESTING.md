# PostgreSQL test database

Local test instance for backend integration checks; it is not production and
listens on `127.0.0.1:55432` only. This environment currently uses PostgreSQL
19.0 installed with Scoop. The project CI/production compatibility target
should still be checked against PostgreSQL 16 before release.

Connection settings are stored in the git-ignored root `.env.pgtest`; do not
copy credentials into chat, logs, or committed files. The database is
`sanmar_test`, owned by the dedicated `sanmar_app` login. The installer's
initial cluster is separate from this application database.

## Reproduce

In PowerShell, load the URL without printing it, then run deploy, seed, and
integration tests:

```powershell
$line = Get-Content .env.pgtest | Select-Object -First 1
$env:DATABASE_URL = $line.Substring('DATABASE_URL='.Length)
$env:STORE = 'prisma'
npm run prisma:deploy
npm run prisma:seed
npm run test:integration
```

The migration command is repeatable and Prisma reports existing migrations as
applied. Seed uses upserts for demo users and `createMany(skipDuplicates)` for
the quiz bank. Integration tests create uniquely suffixed records and do not
clean them up, so this database accumulates test records.

## Verification on 2026-12-11

- `prisma migrate deploy`: both `20260101000000_init` and
  `20260102000000_competitive` applied successfully to a new `sanmar_test` DB.
- `prisma:seed`: ensured the two demo users and inserted 32 quiz questions.
- `npm run test:integration`: 2 passed, 0 failed, 0 skipped against PostgreSQL.
- `npm test`: run separately; see the recorded command output for its final
  count.

## Rollback and limits

There are no down migrations. To discard this disposable test database and
rebuild from scratch, connect as the local cluster administrator and drop only
`sanmar_test`, recreate it owned by `sanmar_app`, then rerun the commands above.
Never use that procedure against production data. For a real deployment, use a
database backup and restore plan; a forward migration does not prove rollback
safety.

This run proves the current Prisma adapters against PostgreSQL 19 on this
machine. It does not establish compatibility with PostgreSQL 16, multi-process
idempotency, production load, disaster recovery, or score replay verification.
