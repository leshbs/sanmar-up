import assert from 'node:assert/strict';
import { FakeGameplay } from './dist/game/FakeGameplay.js';
const game = new FakeGameplay();
try {
 assert.equal(game.getView().state, 'aiming');
 assert.equal(game.moveTo(-100).reason, 'OUT_OF_BOUNDS');
 for (let i=0;i<5;i++) {
  assert.equal(game.drop().ok,true);
  assert.equal(game.drop().reason,'INVALID_STATE');
  if (i===0) {
   game.tick(100); const before=game.getView().activeBlock.yWorldPx;
   game.pause(); game.tick(1000); assert.equal(game.getView().activeBlock.yWorldPx,before);
   game.resume(); assert.equal(game.getView().state,'falling');
  }
  game.tick(10000); assert.equal(game.getView().state,'settling');
  game.tick(400);
 }
 const collapsed=game.getView(); assert.equal(collapsed.state,'rebuilding'); assert.ok(collapsed.currentHeightM<collapsed.localPersonalBestM);
 game.rebuild(); assert.equal(game.getView().state,'aiming'); assert.equal(game.getView().currentHeightM,0); assert.equal(game.getView().localPersonalBestM,collapsed.localPersonalBestM);
 console.log('Fake gameplay: transitions, duplicate drop, pause, collapse and best passed');
} finally { game.dispose(); }

