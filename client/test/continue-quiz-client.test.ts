import assert from 'node:assert/strict';
import test from 'node:test';
import { HttpApiClient } from '../src/services/ApiClient.js';

test('continue quiz client preserves authentication, retry keys and session scope', async () => {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl: typeof fetch = async (url, init = {}) => {
    requests.push({ url: String(url), init });
    return new Response(JSON.stringify({ data: { status: 'open' }, meta: { apiVersion: 1, requestId: 'r' } }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  };
  const api = new HttpApiClient({ baseUrl: '', fetchImpl, getAccessToken: () => 'access' });
  await api.startContinueQuiz('session / one', 'start-key');
  await api.startContinueQuiz('session / one', 'start-key');
  await api.getContinueQuiz('session / one', 'attempt / one');
  await api.answerContinueQuiz('session / one', 'attempt / one', 1, 2, 'answer-key');
  await api.answerContinueQuiz('session / one', 'attempt / one', 1, 2, 'answer-key');

  assert.equal(requests[0]!.url, '/api/game/sessions/session%20%2F%20one/continue-quiz');
  assert.equal(requests[0]!.init.body, '{}');
  assert.equal((requests[0]!.init.headers as Record<string, string>).authorization, 'Bearer access');
  assert.equal((requests[0]!.init.headers as Record<string, string>)['idempotency-key'], 'start-key');
  assert.deepEqual(requests[0], requests[1]);
  assert.equal(requests[2]!.url, '/api/game/sessions/session%20%2F%20one/continue-quiz/attempt%20%2F%20one');
  assert.equal(requests[2]!.init.method, 'GET');
  assert.equal(requests[3]!.url, '/api/game/sessions/session%20%2F%20one/continue-quiz/attempt%20%2F%20one/answer');
  assert.equal(requests[3]!.init.body, JSON.stringify({ questionIndex: 1, optionIndex: 2 }));
  assert.equal((requests[3]!.init.headers as Record<string, string>)['idempotency-key'], 'answer-key');
  assert.deepEqual(requests[3], requests[4]);
});
