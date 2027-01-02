import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';

describe('Phase 0 API foundation', () => {
  const app = createApp();

  it('responds 200 to live health probe without DB', async () => {
    const res = await request(app).get('/api/v1/health?probe=live');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, status: 'alive' });
  });

  it('returns 401 with unified error format for protected routes', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error?.code).toBe('UNAUTHORIZED');
    expect(typeof res.body.error?.message_bn).toBe('string');
    expect(typeof res.body.error?.message_en).toBe('string');
  });

  it('returns 404 with unified error format for unknown routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error?.code).toBe('NOT_FOUND');
  });

  it('registers all 81 API endpoints (68 contract + 13 added: forgot/reset-password, push, admin-team, avatar)', () => {
    const router = (app as unknown as { _router: { stack: Array<{ handle?: { stack?: Array<{ route?: { methods: Record<string, boolean> }; handle?: { stack?: Array<{ route?: { methods: Record<string, boolean> } }> } }> } }> } })._router;
    let count = 0;
    const walk = (stack: unknown[]) => {
      for (const layer of stack) {
        const l = layer as {
          route?: { methods: Record<string, boolean> };
          handle?: { stack?: unknown[] };
        };
        if (l.route) {
          count += Object.keys(l.route.methods).length;
        } else if (l.handle?.stack) {
          walk(l.handle.stack);
        }
      }
    };
    walk(router.stack);
    expect(count).toBe(81);
  });
});
