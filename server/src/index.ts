import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { createBot } from './bot.js';
import { loadConfig } from './config.js';
import { loadContent } from './content.js';
import { AdventDb } from './db.js';
import { startScheduler } from './scheduler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDistDir = path.resolve(__dirname, '../../web/dist');

async function main() {
  const config = loadConfig();
  const content = loadContent({
    dataDir: config.dataDir,
    contentJsonB64: config.contentJsonB64,
    tzOffset: config.tzOffset,
  });

  const dbPath = path.join(config.dataDir, 'advent.db');
  const db = new AdventDb(dbPath);
  const bot = createBot({ config, content, db });
  const app = createApp({
    config,
    content,
    db,
    notifier: bot.notifier,
    webDistDir,
  });

  const server = serve(
    {
      fetch: app.fetch,
      port: config.port,
      hostname: '0.0.0.0',
    },
    (info) => {
      console.log(`[server] listening on http://0.0.0.0:${info.port} (${config.nodeEnv})`);
    },
  );

  await bot.start();
  const stopScheduler = startScheduler({
    content,
    db,
    tzOffset: config.tzOffset,
    notifyOwnerDoorUnlocked: bot.notifyOwnerDoorUnlocked,
    notifyActivationReminder: bot.notifyActivationReminder,
    now: () => config.fakeNowMs ?? Date.now(),
  });

  const shutdown = async () => {
    stopScheduler();
    await bot.stop();
    server.close();
    db.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  console.error('[startup] fatal error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
