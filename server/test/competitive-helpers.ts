import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import type {
  AckChallengeOutcome,
  AnswerQuizAttemptDto,
  ApiSuccess,
  ChallengeDto,
  ChallengeStatus,
  Page,
  QuizAttemptDto,
  QuizCategory,
  QuizOptionIndex,
} from '@sanmar/shared';
import { QUIZ_BANK } from '../src/modules/quiz/bank.js';
import { auth, json } from './helpers.js';

export async function startQuizAttempt(
  app: FastifyInstance,
  token: string,
  category?: QuizCategory,
): Promise<QuizAttemptDto> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/quiz/attempts',
    headers: auth(token),
    payload: category === undefined ? {} : { category },
  });
  assert.equal(response.statusCode, 201, response.body);
  return json<ApiSuccess<QuizAttemptDto>>(response).data;
}

export async function answerQuizAttempt(
  app: FastifyInstance,
  token: string,
  attemptId: string,
  optionIndex: QuizOptionIndex,
): Promise<AnswerQuizAttemptDto> {
  const response = await app.inject({
    method: 'POST',
    url: `/api/quiz/attempts/${attemptId}/answer`,
    headers: auth(token),
    payload: { optionIndex },
  });
  assert.equal(response.statusCode, 200, response.body);
  return json<ApiSuccess<AnswerQuizAttemptDto>>(response).data;
}

/** Plays a correct attempt and returns the single-use challenge token. */
export async function mintChallengeToken(
  app: FastifyInstance,
  token: string,
  category?: QuizCategory,
): Promise<string> {
  const attempt = await startQuizAttempt(app, token, category);
  const question = QUIZ_BANK.find((item) => item.id === attempt.question.questionId);
  assert.ok(question, 'question must exist in the bank');
  const answer = await answerQuizAttempt(
    app,
    token,
    attempt.attemptId,
    question.correctOptionIndex,
  );
  assert.ok(answer.challengeToken, 'a correct answer must mint a challenge token');
  return answer.challengeToken;
}

export async function createChallenge(
  app: FastifyInstance,
  token: string,
  challengeToken: string,
  targetUserId: string,
): Promise<ChallengeDto> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/challenges',
    headers: auth(token),
    payload: { token: challengeToken, targetUserId },
  });
  assert.equal(response.statusCode, 201, response.body);
  return json<ApiSuccess<ChallengeDto>>(response).data;
}

export async function ackChallenge(
  app: FastifyInstance,
  token: string,
  challengeId: string,
  outcome: AckChallengeOutcome,
): Promise<ChallengeDto> {
  const response = await app.inject({
    method: 'POST',
    url: `/api/challenges/${challengeId}/ack`,
    headers: auth(token),
    payload: { outcome },
  });
  assert.equal(response.statusCode, 200, response.body);
  return json<ApiSuccess<ChallengeDto>>(response).data;
}

export async function getInbox(
  app: FastifyInstance,
  token: string,
  query: { status?: ChallengeStatus; cursor?: string; limit?: number } = {},
): Promise<Page<ChallengeDto>> {
  const search = new URLSearchParams();
  if (query.status !== undefined) search.set('status', query.status);
  if (query.cursor !== undefined) search.set('cursor', query.cursor);
  if (query.limit !== undefined) search.set('limit', String(query.limit));
  const suffix = search.size > 0 ? `?${search.toString()}` : '';
  const response = await app.inject({
    method: 'GET',
    url: `/api/challenges/inbox${suffix}`,
    headers: auth(token),
  });
  assert.equal(response.statusCode, 200, response.body);
  return json<ApiSuccess<Page<ChallengeDto>>>(response).data;
}
