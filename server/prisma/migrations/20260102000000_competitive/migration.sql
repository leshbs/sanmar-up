-- SANMAR UP! v1 — competitive systems schema (Developer 5)
-- Additive only: new enum values and new tables; no Developer 4 table is altered.
-- Generated from server/prisma/schema.prisma with:
--   npx prisma migrate diff --from-schema-datamodel prisma/schema.old.prisma \
--     --to-schema-datamodel prisma/schema.prisma --script

-- CreateEnum
CREATE TYPE "QuizAttemptStatus" AS ENUM ('open', 'answered', 'expired');

-- CreateEnum
CREATE TYPE "ChallengeStatus" AS ENUM ('pending', 'applied', 'declined', 'expired');

-- CreateTable
CREATE TABLE "quiz_questions" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "correctOptionIndex" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quiz_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quiz_attempts" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "status" "QuizAttemptStatus" NOT NULL DEFAULT 'open',
    "startedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "answeredAt" TIMESTAMP(3),
    "chosenOptionIndex" INTEGER,
    "correct" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quiz_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenge_tokens" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),

    CONSTRAINT "challenge_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "challenges" (
    "id" TEXT NOT NULL,
    "tokenId" TEXT NOT NULL,
    "senderUserId" TEXT NOT NULL,
    "targetUserId" TEXT NOT NULL,
    "status" "ChallengeStatus" NOT NULL DEFAULT 'pending',
    "effectId" TEXT NOT NULL,
    "effectKind" TEXT NOT NULL,
    "effectMagnitude" DOUBLE PRECISION NOT NULL,
    "effectDurationMs" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acknowledgedAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "effectStartsAt" TIMESTAMP(3),
    "effectExpiresAt" TIMESTAMP(3),

    CONSTRAINT "challenges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "quiz_questions_category_active_idx" ON "quiz_questions"("category", "active");

-- CreateIndex
CREATE INDEX "quiz_attempts_userId_status_expiresAt_idx" ON "quiz_attempts"("userId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "quiz_attempts_userId_startedAt_idx" ON "quiz_attempts"("userId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "challenge_tokens_attemptId_key" ON "challenge_tokens"("attemptId");

-- CreateIndex
CREATE INDEX "challenge_tokens_userId_usedAt_idx" ON "challenge_tokens"("userId", "usedAt");

-- CreateIndex
CREATE UNIQUE INDEX "challenges_tokenId_key" ON "challenges"("tokenId");

-- CreateIndex
CREATE INDEX "challenges_targetUserId_status_createdAt_idx" ON "challenges"("targetUserId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "challenges_senderUserId_createdAt_idx" ON "challenges"("senderUserId", "createdAt");

-- CreateIndex
CREATE INDEX "challenges_targetUserId_createdAt_idx" ON "challenges"("targetUserId", "createdAt");

-- AddForeignKey
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "quiz_questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_tokens" ADD CONSTRAINT "challenge_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenge_tokens" ADD CONSTRAINT "challenge_tokens_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "quiz_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "challenge_tokens"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_senderUserId_fkey" FOREIGN KEY ("senderUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
