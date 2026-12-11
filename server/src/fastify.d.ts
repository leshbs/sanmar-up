import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AppConfig } from './config.js';
import type { Clock } from './clock.js';
import type { Store } from './store/types.js';

declare module 'fastify' {
  interface FastifyInstance {
    store: Store;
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
