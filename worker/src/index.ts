import 'dotenv/config';
import pg from 'pg';
import { prisma } from '@carehub/db';
import { runHeartbeat } from './jobs/heartbeat/index.js';
import { runDoseGenerator } from './jobs/dose-generator/index.js';
import { runOutageCheck } from './jobs/outage/index.js';
import { runCleanup } from './jobs/cleanup/index.js';
import { runInteractionCheck } from './jobs/interaction/index.js';
import { runEscalation } from './jobs/escalation/index.js';
import { runRefillCheck } from './jobs/refill/index.js';
import { runPushReminders } from './jobs/push/index.js';

const CRON_INTERVAL_MS = 30_000;
const RECONNECT_DELAY_MS = 5_000;

let shuttingDown = false;
let listenClient: pg.Client | null = null;
let cronTimer: NodeJS.Timeout | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;

async function runCycle() {
  try {
    await runHeartbeat();
    await runDoseGenerator();
    await runPushReminders();
    await runEscalation();
    await runInteractionCheck();
    await runRefillCheck();
    await runOutageCheck();
    await runCleanup();
  } catch (err) {
    console.error('Worker cycle error:', err instanceof Error ? err.message : 'unknown');
  }
}

async function connectListener() {
  if (shuttingDown) return;
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error('Worker: DATABASE_URL missing');
    return;
  }

  try {
    const client = new pg.Client({ connectionString: dbUrl });
    listenClient = client;

    client.on('error', (err) => {
      console.error('Worker LISTEN error:', err.message);
      scheduleReconnect();
    });

    client.on('end', () => {
      if (!shuttingDown) scheduleReconnect();
    });

    client.on('notification', (msg) => {
      if (msg.channel === 'carehub_events') {
        void runInteractionCheck();
      }
    });

    await client.connect();
    await client.query('LISTEN carehub_events');
    console.log('Worker LISTEN connected to carehub_events');
  } catch (err) {
    console.error('Worker LISTEN connect failed:', err instanceof Error ? err.message : 'unknown');
    scheduleReconnect();
  }
}

function scheduleReconnect() {
  if (shuttingDown || reconnectTimer) return;
  listenClient?.removeAllListeners();
  listenClient?.end().catch(() => undefined);
  listenClient = null;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void connectListener();
  }, RECONNECT_DELAY_MS);
}

async function start() {
  console.log('CareHub worker starting...');
  await runHeartbeat();
  await connectListener();
  cronTimer = setInterval(() => void runCycle(), CRON_INTERVAL_MS);
}

async function shutdown(signal: string) {
  shuttingDown = true;
  console.log(`Worker received ${signal}, shutting down...`);
  if (cronTimer) clearInterval(cronTimer);
  if (reconnectTimer) clearTimeout(reconnectTimer);
  if (listenClient) await listenClient.end().catch(() => undefined);
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

void start();
