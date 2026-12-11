import { FakeGameplay } from './FakeGameplay.js';
import type { GameplayPort } from './GameplayPort.js';
// Replace this factory with the D2 adapter after the shared contract is agreed.
export const createGameplay = (): GameplayPort => new FakeGameplay();
