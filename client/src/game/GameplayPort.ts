export type BlockType = 'I' | 'O' | 'T' | 'L' | 'J' | 'S' | 'Z';
export { SHAPES } from './geometry.js';
export type Phase = 'ready' | 'aiming' | 'falling' | 'settling' | 'paused' | 'rebuilding';
export interface Block { id: string; type: BlockType; xWorldPx: number; yWorldPx: number; rotationDeg: number; opacity?: number }
export interface View { state: Phase; currentHeightM: number; localPersonalBestM: number; verifiedPersonalBestM: number | null; activeBlock: Block | null; nextBlock: BlockType; blocks: readonly Block[]; camera: { topWorldPx: number; widthWorldPx: number; heightWorldPx: number }; cellSizeWorldPx: number; foundationTopY: number; failure?: 'SETTLE_TIMEOUT' | 'COLLAPSE' | string | null }
export type Result = { ok: true } | { ok: false; reason: 'INVALID_STATE' | 'OUT_OF_BOUNDS' | 'OVERLAP' | 'NOT_FOUND' };
export interface GameplayPort { getView(): View; moveTo(xWorldPx: number): Result; rotate(): Result; drop(): Result; pause(): Result; resume(): Result; rebuild(): Result; subscribe(listener: (view: View) => void): () => void; dispose(): void }
