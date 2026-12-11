import test from 'node:test';
import assert from 'node:assert/strict';
import { GameRules, ScoreSystem } from '../src/game/index.js';

test('current height can fall while personal best stays', () => {
  const score = new ScoreSystem(new GameRules(), {
    localPersonalBestM: 10,
    verifiedPersonalBestM: 20,
    now: () => 1_000,
  });

  score.update(5);
  assert.equal(score.currentHeightM, 5);
  assert.equal(score.localPersonalBestM, 10);
  assert.equal(score.verifiedPersonalBestM, 20);

  score.update(12);
  assert.equal(score.currentHeightM, 12);
  assert.equal(score.localPersonalBestM, 12);
  assert.equal(score.getState().isNewPersonalBest, true);

  score.update(3);
  const state = score.getState();
  assert.equal(state.currentHeightM, 3);
  assert.equal(state.localPersonalBestM, 12);
  assert.equal(state.verifiedPersonalBestM, 20);
  assert.equal(state.sessionBestM, 12);
});

test('verified personal best is only changed by an explicit server update', () => {
  const score = new ScoreSystem(new GameRules(), { verifiedPersonalBestM: 20 });
  score.update(50);
  assert.equal(score.verifiedPersonalBestM, 20);
  score.setVerifiedPersonalBestM(30);
  assert.equal(score.verifiedPersonalBestM, 30);
  score.setVerifiedPersonalBestM(null);
  assert.equal(score.verifiedPersonalBestM, null);
});

test('invalid heights are ignored', () => {
  const score = new ScoreSystem(new GameRules({ maxHeightM: 100 }), {
    localPersonalBestM: 5,
  });
  score.update(50);
  score.update(5000);
  assert.equal(score.currentHeightM, 50);
  assert.equal(score.localPersonalBestM, 50);
});

test('new session resets current run but keeps personal bests', () => {
  const score = new ScoreSystem(new GameRules(), {
    localPersonalBestM: 12,
    verifiedPersonalBestM: 20,
  });
  score.update(15);
  score.newSession();
  const state = score.getState();
  assert.equal(state.currentHeightM, 0);
  assert.equal(state.sessionBestM, 0);
  assert.equal(state.localPersonalBestM, 15);
  assert.equal(state.verifiedPersonalBestM, 20);
});

test('records capture meaningful height changes and candidates', () => {
  let now = 1_000;
  const score = new ScoreSystem(new GameRules(), { now: () => now });
  score.update(4);
  now += 100;
  score.update(4);
  now += 100;
  score.recordCandidate(4);
  const records = score.getState().records;
  assert.equal(records.length, 2);
  assert.deepEqual(
    records.map((record) => record.heightM),
    [4, 4],
  );
  assert.equal(records.every((record) => record.status === 'local'), true);
});

test('submission eligibility requires a plausible positive height', () => {
  const score = new ScoreSystem(new GameRules({ maxHeightM: 100 }));
  assert.equal(score.canSubmit(0), false);
  assert.equal(score.canSubmit(1), true);
  assert.equal(score.canSubmit(101), false);
});
