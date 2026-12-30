import { prisma } from '@carehub/db';

const WORKER_NAME = 'carehub-worker';

export async function runHeartbeat(): Promise<void> {
  await prisma.workerHeartbeat.upsert({
    where: { workerName: WORKER_NAME },
    create: {
      workerName: WORKER_NAME,
      lastHeartbeatAt: new Date(),
      lastSuccessAt: new Date(),
    },
    update: {
      lastHeartbeatAt: new Date(),
      lastSuccessAt: new Date(),
      consecutiveFailures: 0,
      lastError: null,
    },
  });
}
