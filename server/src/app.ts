import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { API_VERSION, LIMITS } from '@sanmar/shared';
import type { AppConfig } from './config.js';
import { systemClock, type Clock } from './clock.js';
import { ApiError, apiErrors, apiFailure } from './errors.js';
import { newId } from './ids.js';
import { createCompetitiveStore, createStore, type Store } from './store/index.js';
import { verifyAccessToken } from './auth/service.js';
import { authRoutes } from './modules/auth/routes.js';
import { playerRoutes } from './modules/players/routes.js';
import { sessionRoutes } from './modules/sessions/routes.js';
import { scoreRoutes } from './modules/scores/routes.js';
import { leaderboardRoutes } from './modules/leaderboard/routes.js';
import { quizRoutes } from './modules/quiz/routes.js';
import { QuizService } from './modules/quiz/service.js';
import { challengeRoutes } from './modules/challenges/routes.js';
import { ChallengeService } from './modules/challenges/service.js';
import { POWER_UP_CATALOG } from './modules/powerups/bank.js';
import { eventRoutes } from './modules/events/routes.js';
import { EventService } from './modules/events/service.js';
import { powerUpRoutes } from './modules/powerups/routes.js';
import { PowerUpService } from './modules/powerups/service.js';
import type { CompetitiveStore } from './store/competitive.js';
import type { PowerUpStore } from './store/powerups.js';
import { MemoryPowerUpStore } from './store/memory-powerups.js';
import { MemoryRewardStore } from './store/memory-rewards.js';
import type { RewardStore } from './store/rewards.js';
import { realtimeRoutes } from './modules/realtime/routes.js';
import { MemoryEventTransport, type EventTransport } from './events/transport.js';
import { MemorySocketTicketStore, type SocketTicketStore } from './events/tickets.js';
import { send } from './http.js';

export type BuildAppOptions = {
  config: AppConfig;
  store?: Store;
  clock?: Clock;
  competitiveStore?: CompetitiveStore;
  events?: EventTransport;
  socketTickets?: SocketTicketStore;
  powerUpStore?: PowerUpStore;
  rewardStore?: RewardStore;
};

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const { config } = options;
  const store = options.store ?? (await createStore(config));
  const clock = options.clock ?? systemClock;
  // Falls back to the same backend as the core store: memory by default,
  // PostgreSQL when STORE=prisma (which also seeds the quiz bank).
  const competitiveStore = options.competitiveStore ?? (await createCompetitiveStore(config));
  const events = options.events ?? new MemoryEventTransport();
  const socketTickets = options.socketTickets ?? new MemorySocketTicketStore();
  const powerUpStore = options.powerUpStore ?? new MemoryPowerUpStore(POWER_UP_CATALOG);
  const rewardStore = options.rewardStore ?? new MemoryRewardStore();

  const app = Fastify({
    logger: config.nodeEnv === 'test' ? false : { level: config.logLevel },
    bodyLimit: LIMITS.maxBodyBytes,
    genReqId: () => newId('req'),
    trustProxy: true,
  });

  app.decorate('store', store);
  app.decorate('config', config);
  app.decorate('clock', clock);
  app.decorate('competitiveStore', competitiveStore);
  app.decorate('events', events);
  app.decorate('socketTickets', socketTickets);
  app.decorate('quiz', new QuizService(competitiveStore, clock));
  app.decorate('challenges', new ChallengeService(competitiveStore, store, clock, events));
  app.decorate('powerUps', new PowerUpService(powerUpStore, clock));
  // `events` is already the realtime transport; the game-event catalog is
  // exposed separately so the two never shadow each other.
  app.decorate('gameEvents', new EventService(rewardStore, clock));

  await app.register(cookie);
  await app.register(cors, {
    origin: config.corsOrigin,
    credentials: true,
  });
  await app.register(rateLimit, {
    global: true,
    max: config.rateLimitMax,
    timeWindow: config.rateLimitWindow,
    errorResponseBuilder: (request, context) =>
      apiFailure(request.id, {
        code: 'RATE_LIMITED',
        message: `Rate limit exceeded, retry after ${context.after}`,
      }),
  });

  app.decorate('authenticate', async (request) => {
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : null;
    if (!token) throw apiErrors.unauthenticated();
    const userId = verifyAccessToken(config, token);
    if (!userId) throw apiErrors.unauthenticated('Invalid or expired access token');
    const user = await store.findUserById(userId);
    if (!user) throw apiErrors.unauthenticated('Invalid or expired access token');
    request.user = { id: user.id, username: user.username };
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ApiError) {
      return reply
        .status(error.statusCode)
        .send(
          apiFailure(request.id, {
            code: error.code,
            message: error.message,
            ...(error.details === undefined ? {} : { details: error.details }),
          }),
        );
    }

    const statusCode =
      typeof (error as { statusCode?: unknown }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;

    if (statusCode === 429) {
      return reply
        .status(429)
        .send(apiFailure(request.id, { code: 'RATE_LIMITED', message: 'Too many requests' }));
    }
    if (statusCode < 500) {
      return reply.status(statusCode).send(
        apiFailure(request.id, {
          code: 'VALIDATION_ERROR',
          message: error.message,
        }),
      );
    }

    request.log.error({ err: error }, 'unhandled request error');
    return reply
      .status(500)
      .send(apiFailure(request.id, { code: 'INTERNAL_ERROR', message: 'Internal server error' }));
  });

  app.setNotFoundHandler((request, reply) =>
    reply
      .status(404)
      .send(apiFailure(request.id, { code: 'NOT_FOUND', message: 'Route not found' })),
  );

  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('x-request-id', request.id);
    reply.header('x-api-version', String(API_VERSION));
    return payload;
  });

  app.get('/api/health', async (_request, reply) =>
    send(reply, {
      status: 'ok' as const,
      store: config.store,
      time: clock.now().toISOString(),
    }),
  );

  await app.register(authRoutes);
  await app.register(playerRoutes);
  await app.register(sessionRoutes);
  await app.register(scoreRoutes);
  await app.register(leaderboardRoutes);
  await app.register(quizRoutes);
  await app.register(challengeRoutes);
  await app.register(powerUpRoutes);
  await app.register(eventRoutes);
  await app.register(realtimeRoutes);

  // A transport that owns resources (the WebSocket server) is closed by whoever
  // created it, so `buildApp` never tears it down behind the caller's back.
  return app;
}
