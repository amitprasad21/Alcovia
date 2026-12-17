import { createApp } from './app.js';
import { env } from './config/env.js';
import { schedulerService } from './services/scheduler.service.js';

async function main() {
  const app = createApp();

  // Bind HTTP port immediately so Render/healthchecks succeed without waiting on Redis
  const server = app.listen(env.PORT, () => {
    console.log(`[API] Alcovia backend running on http://localhost:${env.PORT}`);
  });

  schedulerService.startWorker();
  schedulerService
    .recoverPendingJobs()
    .then((recovered) => {
      console.log(`[Scheduler] BullMQ worker started. Recovered ${recovered} pending jobs.`);
    })
    .catch((err) => {
      console.warn('[Scheduler] Pending job recovery skipped:', (err as Error).message);
    });

  const shutdown = async () => {
    console.log('[API] Shutting down gracefully...');
    await schedulerService.stopWorker();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
