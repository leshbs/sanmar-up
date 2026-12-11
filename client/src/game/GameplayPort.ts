export type BlockType = 'I' | 'O' | 'T' | 'L' | 'J' | 'S' | 'Z';
// Temporary copy of the proposed cells in KONTRAK-KERJA-DAN-INTEGRASI.md.
export const SHAPES: Record<BlockType, readonly (readonly [number, number])[]> = {
 I:[[0,0],[1,0],[2,0],[3,0]], O:[[0,0],[1,0],[0,1],[1,1]], T:[[0,0],[1,0],[2,0],[1,1]],
 L:[[0,0],[0,1],[1,1],[2,1]], J:[[2,0],[0,1],[1,1],[2,1]], S:[[1,0],[2,0],[0,1],[1,1]], Z:[[0,0],[1,0],[1,1],[2,1]]
};
export type Phase = 'ready' | 'aiming' | 'falling' | 'settling' | 'paused' | 'rebuilding';
export interface Block { id: string; type: BlockType; xWorldPx: number; yWorldPx: number; rotationDeg: number }
export interface View { state: Phase; currentHeightM: number; localPersonalBestM: number; verifiedPersonalBestM: number | null; activeBlock: Block | null; nextBlock: BlockType; blocks: readonly Block[]; camera: { topWorldPx: number; widthWorldPx: number; heightWorldPx: number }; cellSizeWorldPx: number; foundationTopY: number }
export type Result = { ok: true } | { ok: false; reason: 'INVALID_STATE' | 'OUT_OF_BOUNDS' | 'OVERLAP' | 'NOT_FOUND' };
export interface GameplayPort { getView(): View; moveTo(xWorldPx: number): Result; rotate(): Result; drop(): Result; pause(): Result; resume(): Result; rebuild(): Result; subscribe(listener: (view: View) => void): () => void; dispose(): void }
