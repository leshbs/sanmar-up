import assert from 'node:assert/strict';
import test from 'node:test';
import { COMPETITIVE_LIMITS, type ApiFailure, type ApiSuccess, type QuizAttemptDto, type QuizOptionIndex } from '@sanmar/shared';
import { QUIZ_BANK } from '../src/modules/quiz/bank.js';
import { answerQuizAttempt, startQuizAttempt } from './competitive-helpers.js';
import { auth, createAccount, createTestContext, json } from './helpers.js';

function questionFor(attempt: QuizAttemptDto) {
  const question = QUIZ_BANK.find((item) => item.id === attempt.question.questionId);
  assert.ok(question, 'served question must exist in the bank');
  return question;
}

function wrongOption(attempt: QuizAttemptDto): QuizOptionIndex {
  return ((questionFor(attempt).correctOptionIndex + 1) % 4) as QuizOptionIndex;
}

test('a question payload never exposes the correct option', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'quiz_leak');

  const attempt = await startQuizAttempt(app, account.token);

  assert.equal(attempt.status, 'open');
  assert.equal(attempt.question.options.length, 4);
  assert.equal(attempt.correct, null);
  assert.equal(attempt.chosenOptionIndex, null);
  assert.deepEqual(Object.keys(attempt.question).sort(), [
    'category',
    'difficulty',
    'options',
    'prompt',
    'questionId',
  ]);
  assert.equal(JSON.stringify(attempt).includes('correctOptionIndex'), false);
});

test('a correct answer mints a single-use token bound to the player', async (t) => {
  const { app, competitiveStore } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'quiz_correct');

  const attempt = await startQuizAttempt(app, account.token);
  const question = questionFor(attempt);
  const answer = await answerQuizAttempt(
    app,
    account.token,
    attempt.attemptId,
    question.correctOptionIndex,
  );

  assert.equal(answer.correct, true);
  assert.equal(answer.correctOptionIndex, question.correctOptionIndex);
  assert.ok(answer.challengeToken);
  const token = await competitiveStore.findChallengeToken(answer.challengeToken);
  assert.equal(token?.userId, account.userId);
  assert.equal(token?.usedAt, null);

  const replay = await app.inject({
    method: 'POST',
    url: `/api/quiz/attempts/${attempt.attemptId}/answer`,
    headers: auth(account.token),
    payload: { optionIndex: question.correctOptionIndex },
  });
  assert.equal(replay.statusCode, 409, replay.body);
  assert.equal(json<ApiFailure>(replay).error.code, 'CONFLICT');
});

test('a wrong answer reveals the answer but issues no token', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'quiz_wrong');

  const attempt = await startQuizAttempt(app, account.token);
  const question = questionFor(attempt);
  const answer = await answerQuizAttempt(app, account.token, attempt.attemptId, wrongOption(attempt));

  assert.equal(answer.correct, false);
  assert.equal(answer.challengeToken, null);
  assert.equal(answer.challengeTokenExpiresAt, null);
  assert.equal(answer.correctOptionIndex, question.correctOptionIndex);
});

test('an attempt expires after its TTL and can no longer be answered', async (t) => {
  const { app, clock } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'quiz_expiry');

  const attempt = await startQuizAttempt(app, account.token);
  clock.advanceMs(COMPETITIVE_LIMITS.quiz.attemptTtlMs + 1);

  const read = await app.inject({
    method: 'GET',
    url: `/api/quiz/attempts/${attempt.attemptId}`,
    headers: auth(account.token),
  });
  assert.equal(read.statusCode, 200, read.body);
  assert.equal(json<ApiSuccess<QuizAttemptDto>>(read).data.status, 'expired');

  const late = await app.inject({
    method: 'POST',
    url: `/api/quiz/attempts/${attempt.attemptId}/answer`,
    headers: auth(account.token),
    payload: { optionIndex: 0 },
  });
  assert.equal(late.statusCode, 410, late.body);
  assert.equal(json<ApiFailure>(late).error.code, 'EXPIRED');

  // A fresh attempt is allowed once the previous one is terminal.
  const next = await startQuizAttempt(app, account.token);
  assert.equal(next.status, 'open');
});

test('a player cannot hold two open attempts at once', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'quiz_open');

  const first = await startQuizAttempt(app, account.token);
  const second = await app.inject({
    method: 'POST',
    url: '/api/quiz/attempts',
    headers: auth(account.token),
    payload: {},
  });

  assert.equal(second.statusCode, 409, second.body);
  const failure = json<ApiFailure>(second);
  assert.equal(failure.error.code, 'CONFLICT');
  assert.deepEqual(failure.error.details, {
    attemptId: first.attemptId,
    expiresAt: first.expiresAt,
  });
});

test('quiz attempts are rate limited per rolling hour', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'quiz_limit');

  for (let index = 0; index < COMPETITIVE_LIMITS.quiz.maxAttemptsPerHour; index += 1) {
    const attempt = await startQuizAttempt(app, account.token);
    await answerQuizAttempt(app, account.token, attempt.attemptId, wrongOption(attempt));
  }

  const blocked = await app.inject({
    method: 'POST',
    url: '/api/quiz/attempts',
    headers: auth(account.token),
    payload: {},
  });
  assert.equal(blocked.statusCode, 429, blocked.body);
  assert.equal(json<ApiFailure>(blocked).error.code, 'RATE_LIMITED');
});

test('recently served questions are avoided for the same player', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'quiz_recent');

  const first = await startQuizAttempt(app, account.token);
  await answerQuizAttempt(app, account.token, first.attemptId, wrongOption(first));
  const second = await startQuizAttempt(app, account.token);

  assert.notEqual(second.question.questionId, first.question.questionId);
});

test('attempts are private to their owner', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const owner = await createAccount(app, 'quiz_owner');
  const other = await createAccount(app, 'quiz_other');

  const attempt = await startQuizAttempt(app, owner.token);
  const response = await app.inject({
    method: 'GET',
    url: `/api/quiz/attempts/${attempt.attemptId}`,
    headers: auth(other.token),
  });

  assert.equal(response.statusCode, 403, response.body);
});

test('a category filter picks a matching question and bad input is rejected', async (t) => {
  const { app } = await createTestContext();
  t.after(() => app.close());
  const account = await createAccount(app, 'quiz_category');

  const attempt = await startQuizAttempt(app, account.token, 'science');
  assert.equal(attempt.question.category, 'science');

  const badIndex = await app.inject({
    method: 'POST',
    url: `/api/quiz/attempts/${attempt.attemptId}/answer`,
    headers: auth(account.token),
    payload: { optionIndex: 4 },
  });
  assert.equal(badIndex.statusCode, 400, badIndex.body);

  const unknownField = await app.inject({
    method: 'POST',
    url: '/api/quiz/attempts',
    headers: auth(account.token),
    payload: { difficulty: 'hard' },
  });
  assert.equal(unknownField.statusCode, 400, unknownField.body);
});
