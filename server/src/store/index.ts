import type { AppConfig } from '../config.js';
import { MemoryStore } from './memory.js';
import type { Store } from './types.js';

export async function createStore(config: AppConfig): Promise<Store> {
  if (config.store === 'prisma') {
    const { PrismaStore } = await import('./prisma.js');
    return PrismaStore.connect(config);
  }
  return new MemoryStore();
}

export { MemoryStore };
export type { Store } from './types.js';
