import { D2Adapter } from './D2Adapter.js';
import type { GameplayPort } from './GameplayPort.js';
export const createGameplay = (): GameplayPort => new D2Adapter();
