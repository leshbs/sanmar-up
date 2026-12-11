import type { AckChallengeOutcome, ActionInput, CreateChallengeDto, QuizCategory, SubmitScoreDto, TowerSnapshotInput } from '@sanmar/shared';
import type { ApiClient } from '../services/ApiClient.js';

/** An operation owns its key and immutable payload for every retry. */
export function createOnlineOperations(api: ApiClient, makeKey: () => string = () => crypto.randomUUID()) {
  return {
    challenge(input: CreateChallengeDto) { const key = makeKey(), body = structuredClone(input); return () => api.createChallenge(structuredClone(body), key); },
    acknowledgeChallenge(id: string, outcome: AckChallengeOutcome) { const key = makeKey(); return () => api.acknowledgeChallenge(id, outcome, key); },
    createSession(rulesetId: string) { const key = makeKey(); return () => api.createSession(rulesetId, key); },
    actions(sessionId: string, actions: ActionInput[]) { const key = makeKey(), body = structuredClone(actions); return () => api.submitActions(sessionId, structuredClone(body), key); },
    score(input: SubmitScoreDto) { const key = makeKey(), body = structuredClone(input); return () => api.submitScore(structuredClone(body), key); },
    tower(sessionId: string, snapshot: TowerSnapshotInput) { const key = makeKey(), body = structuredClone(snapshot); return () => api.putTowerSnapshot(sessionId, structuredClone(body), key); },
    finish(sessionId: string, seq: number) { const key = makeKey(); return () => api.finishSession(sessionId, seq, key); },

    /* ---------------- Competitive (D5) ---------------- */
    /* The server scopes a challenge key per challenge, so one key cannot replay
     * a response onto a different challenge. */
    startQuizAttempt(category?: QuizCategory) {
      const key = makeKey();
      return () => api.startQuizAttempt(category, key);
    },
    answerQuizAttempt(attemptId: string, optionIndex: 0 | 1 | 2 | 3) {
      const key = makeKey();
      return () => api.answerQuizAttempt(attemptId, optionIndex, key);
    },
    createChallenge(input: CreateChallengeDto) {
      const key = makeKey(), body = structuredClone(input);
      return () => api.createChallenge(structuredClone(body), key);
    },
    ackChallenge(challengeId: string, outcome: AckChallengeOutcome) {
      const key = makeKey();
      return () => api.acknowledgeChallenge(challengeId, outcome, key);
    },
    /* Activation is not idempotent on the server: the usage limit allows five
     * activations per day, so a retry with a fresh key would consume a second
     * one. The caller must reuse the same key for retries of one intent. */
    activatePowerUp(powerUpId: string) {
      const key = makeKey();
      return () => api.activatePowerUp(powerUpId, key);
    },
    claimReward(rewardId: string) {
      const key = makeKey();
      return () => api.claimReward(rewardId, key);
    },
  };
}