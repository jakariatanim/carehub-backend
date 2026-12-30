import { createApp } from './app.js';
import { config } from './shared/config.js';
import { prisma } from '@carehub/db';

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`CareHub backend listening on port ${config.port} (${config.appEnv})`);
});

async function shutdown(signal: string) {
  console.log(`Backend received ${signal}, shutting down...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
