import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AppConfig } from './config.js';
import type { Clock } from './clock.js';
import type { ChallengeService } from './modules/challenges/service.js';
import type { QuizService } from './modules/quiz/service.js';
import type { EventTransport } from './events/transport.js';
import type { CompetitiveStore } from './store/competitive.js';
import type { Store } from './store/types.js';

declare module 'fastify' {
  interface FastifyInstance {
    store: Store;
    competitiveStore: CompetitiveStore;
    events: EventTransport;
    quiz: QuizService;
    challenges: ChallengeService;
    config: AppConfig;
    clock: Clock;
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }

  interface FastifyRequest {
    user?: {
      id: string;
      username: string;
    };
  }
}
