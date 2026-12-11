import type { ActionInput, SubmitScoreDto, TowerSnapshotInput, CreateChallengeDto, AckChallengeOutcome } from '@sanmar/shared';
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
  };
}
