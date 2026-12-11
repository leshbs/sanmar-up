import { existsSync } from 'node:fs';
import { config as loadEnv } from 'dotenv';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';

// Works whether the process starts in `server/` (npm workspace scripts) or the repo root.
for (const candidate of ['.env', '../.env']) {
  if (existsSync(candidate)) {
    loadEnv({ path: candidate });
    break;
  }
}

const config = loadConfig();
const app = await buildApp({ config });

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, 'shutting down');
  await app.close();
  process.exit(0);
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
