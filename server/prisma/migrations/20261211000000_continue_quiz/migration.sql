CREATE TABLE "continue_quiz_attempts" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "requestKey" TEXT NOT NULL,
  "questionIds" JSONB NOT NULL,
  "answers" JSONB NOT NULL,
  "status" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "continue_quiz_attempts_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "game_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "continue_quiz_attempts_userId_sessionId_requestKey_key" ON "continue_quiz_attempts"("userId", "sessionId", "requestKey");
CREATE INDEX "continue_quiz_attempts_userId_startedAt_idx" ON "continue_quiz_attempts"("userId", "startedAt");
