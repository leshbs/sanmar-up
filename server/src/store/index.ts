import type { AppConfig } from '../config.js';
import type { CompetitiveStore } from './competitive.js';
import { QUIZ_BANK } from '../modules/quiz/bank.js';
import { MemoryCompetitiveStore } from './memory-competitive.js';
import { MemoryStore } from './memory.js';
import type { Store } from './types.js';

export async function createStore(config: AppConfig): Promise<Store> {
  if (config.store === 'prisma') {
    const { PrismaStore } = await import('./prisma.js');
    return PrismaStore.connect(config);
  }
  return new MemoryStore();
}

/**
 * Competitive storage follows the same switch as the core store so quiz attempts
 * and challenges are not silently kept in memory once PostgreSQL is enabled.
 * The v1 quiz bank is seeded on connect; existing rows are never overwritten.
 */
export async function createCompetitiveStore(config: AppConfig): Promise<CompetitiveStore> {
  if (config.store === 'prisma') {
    const { PrismaCompetitiveStore } = await import('./prisma-competitive.js');
    const store = await PrismaCompetitiveStore.connect(config);
    await store.seedQuizQuestions(QUIZ_BANK);
    return store;
  }
  return new MemoryCompetitiveStore(QUIZ_BANK);
}

export { MemoryCompetitiveStore, MemoryStore };
export type { CompetitiveStore, Store };
