import type { FastifyRequest as FastifyRequestBase } from 'fastify';
import type { AppConfig } from './config.js';
import type { Clock } from './clock.js';
import type { EventTransport } from './events/transport.js';
import type { SocketTicketStore } from './events/tickets.js';
import type { ChallengeService } from './modules/challenges/service.js';
import type { PowerUpService } from './modules/powerups/service.js';
import type { EventService } from './modules/events/service.js';
import type { QuizService } from './modules/quiz/service.js';
import type { CompetitiveStore } from './store/competitive.js';
import type { Store } from './store/types.js';

declare module 'fastify' {
  interface FastifyInstance {
    store: Store;
    competitiveStore: CompetitiveStore;
    config: AppConfig;
    clock: Clock;
    events: EventTransport;
    socketTickets: SocketTicketStore;
    quiz: QuizService;
    challenges: ChallengeService;
    powerUps: PowerUpService;
    gameEvents: EventService;
    authenticate(request: FastifyRequestBase): Promise<void>;
  }

  interface FastifyRequest {
    user?: { id: string; username: string };
  }
}
