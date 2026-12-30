import { randomBytes } from 'node:crypto';

interface SseTokenEntry {
  userId: string;
  expiresAt: number;
}

const TTL_MS = 30_000;
const store = new Map<string, SseTokenEntry>();

// Per AUDIT_FIXES.md: clean expired sse-tokens in the API process.
const cleanupTimer = setInterval(() => {
  const now = Date.now();
  for (const [token, entry] of store.entries()) {
    if (entry.expiresAt <= now) {
      store.delete(token);
    }
  }
}, 60_000);
cleanupTimer.unref();

export function issueSseToken(userId: string): { token: string; expiresInSeconds: number } {
  const token = randomBytes(24).toString('base64url');
  store.set(token, { userId, expiresAt: Date.now() + TTL_MS });
  return { token, expiresInSeconds: Math.floor(TTL_MS / 1000) };
}

export function consumeSseToken(token: string): string | null {
  const entry = store.get(token);
  if (!entry) return null;
  store.delete(token);
  if (entry.expiresAt <= Date.now()) return null;
  return entry.userId;
}
