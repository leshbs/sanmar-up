import test from 'node:test';
import assert from 'node:assert/strict';
import { STANDARD_RULESET } from '@sanmar/shared';
import { BOARD_COLUMNS, BOARD_WIDTH_WORLD_PX } from '../src/game/board.js';

test('local board spans ten ruleset cells', () => {
  assert.equal(BOARD_COLUMNS, 10);
  assert.equal(BOARD_WIDTH_WORLD_PX, 10 * STANDARD_RULESET.config.cellSizeWorldPx);
});
