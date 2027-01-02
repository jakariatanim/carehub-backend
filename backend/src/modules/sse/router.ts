import { Router, type Response } from 'express';
import pg from 'pg';
import { prisma } from '@carehub/db';
import { consumeSseToken } from '../auth/sse-tokens.js';
import { sendError } from '../../shared/errors.js';

export const sseRouter = Router();

const PING_INTERVAL_MS = 25_000;
const RECONNECT_DELAY_MS = 5_000;
const clients = new Map<string, Set<Response>>();

let listenerStarted = false;
let listenClient: pg.Client | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;
let heartbeatTimer: NodeJS.Timeout | null = null;

function addClient(userId: string, res: Response) {
  let set = clients.get(userId);
  if (!set) {
    set = new Set();
    clients.set(userId, set);
  }
  set.add(res);
}

function removeClient(userId: string, res: Response) {
  const set = clients.get(userId);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) {
    clients.delete(userId);
  }
}

export function emitToUser(userId: string, payload: Record<string, unknown>) {
  const set = clients.get(userId);
  if (!set || set.size === 0) return;
  const eventName = typeof payload.event === 'string' ? payload.event : 'message';
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) {
    if (!res.writableEnded) {
      res.write(frame);
    }
  }
}

export function disconnectUserSse(userId: string) {
  const set = clients.get(userId);
  if (!set) return;
  for (const res of set) {
    if (!res.writableEnded) {
      res.end();
    }
  }
  clients.delete(userId);
}

async function handlePgNotification(raw: string | undefined) {
  if (!raw) return;
  try {
    const payload = JSON.parse(raw) as Record<string, unknown>;
    const recipientIds = Array.isArray(payload.recipientIds)
      ? payload.recipientIds.filter((x): x is string => typeof x === 'string')
      : [];

    if (recipientIds.length > 0) {
      for (const uid of new Set(recipientIds)) {
        emitToUser(uid, payload);
      }
      return;
    }

    const patientId = typeof payload.patientId === 'string' ? payload.patientId : null;
    if (!patientId) return;

    const links = await prisma.caregiverLink.findMany({
      where: { patientId, status: 'approved' },
      select: { caregiverId: true },
    });
    const targets = new Set<string>([patientId, ...links.map((l) => l.caregiverId)]);
    for (const uid of targets) {
      emitToUser(uid, payload);
    }
  } catch {
    // Ignore malformed notify payloads
  }
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  listenClient?.removeAllListeners();
  listenClient?.end().catch(() => undefined);
  listenClient = null;
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void connectListener();
  }, RECONNECT_DELAY_MS);
  reconnectTimer.unref();
}

async function connectListener() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl || process.env.VITEST || process.env.NODE_ENV === 'test') return;

  try {
    const client = new pg.Client({ connectionString: dbUrl });
    listenClient = client;

    client.on('error', () => {
      scheduleReconnect();
    });
    client.on('end', () => {
      scheduleReconnect();
    });
    client.on('notification', (msg) => {
      if (msg.channel === 'carehub_events') {
        void handlePgNotification(msg.payload);
      }
    });

    await client.connect();
    await client.query('LISTEN carehub_events');

    heartbeatTimer = setInterval(() => {
      void client.query('SELECT 1').catch(() => scheduleReconnect());
    }, 45_000);
    heartbeatTimer.unref();
  } catch {
    scheduleReconnect();
  }
}

function ensureListenerStarted() {
  if (listenerStarted) return;
  listenerStarted = true;
  void connectListener();
}

// 8: GET /api/v1/events?token=...
sseRouter.get('/events', async (req, res) => {
  ensureListenerStarted();

  const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  if (!token) {
    return sendError(
      res,
      401,
      'SSE_TOKEN_MISSING',
      'SSE টোকেন দেওয়া হয়নি।',
      'SSE token is required.',
    );
  }

  const userId = consumeSseToken(token);
  if (!userId) {
    return sendError(
      res,
      401,
      'SSE_TOKEN_INVALID',
      'SSE টোকেন অবৈধ বা মেয়াদোত্তীর্ণ।',
      'SSE token is invalid or expired.',
    );
  }

  let user: { id: string; isActive: boolean; mustChangePassword: boolean } | null = null;
  try {
    user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isActive: true, mustChangePassword: true },
    });
  } catch {
    return sendError(
      res,
      500,
      'SSE_AUTH_FAILED',
      'অনুমোদন যাচাই করতে সমস্যা হয়েছে।',
      'Failed to verify SSE authentication.',
    );
  }
  if (!user || !user.isActive) {
    return sendError(res, 401, 'UNAUTHORIZED', 'অ্যাকাউন্ট সক্রিয় নয়।', 'Account is not active.');
  }
  if (user.mustChangePassword) {
    return sendError(
      res,
      403,
      'MUST_CHANGE_PASSWORD',
      'কাজ চালিয়ে যেতে আগে পাসওয়ার্ড পরিবর্তন করুন।',
      'Password change is required before continuing.',
    );
  }

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  addClient(userId, res);
  res.write(': connected\n\n');

  const pingTimer = setInterval(() => {
    if (!res.writableEnded) {
      res.write(': ping\n\n');
    }
  }, PING_INTERVAL_MS);

  req.on('close', () => {
    clearInterval(pingTimer);
    removeClient(userId, res);
  });
});
