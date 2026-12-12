import type { NestExpressApplication } from '@nestjs/platform-express';
import { createWorkspaceResponseSchema } from '@q-card/shared';
import request from 'supertest';
import { createTestApp } from './create-test-app.js';

describe('Rate limits (e2e)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const createFrom = (ip: string) => http().post('/api/workspaces').set('X-Forwarded-For', ip);

  function expectRetryAfter(response: request.Response): void {
    expect(response.status).toBe(429);
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
    for (const name of Object.keys(response.headers)) {
      expect(name).not.toMatch(/^(x-ratelimit|retry-after-)/);
    }
    expect(JSON.stringify(response.body)).not.toContain('ThrottlerException');
  }

  it('allows 10 new guests per hour from one IP, then answers 429 with Retry-After', async () => {
    for (let i = 0; i < 10; i++) await createFrom('203.0.113.1').expect(201);
    const blocked = await createFrom('203.0.113.1');
    expectRetryAfter(blocked);
    expect(Number(blocked.headers['retry-after'])).toBeLessThanOrEqual(3600);
    await createFrom('203.0.113.2').expect(201);
  });

  it('counts an IPv6 client by its /64 subnet', async () => {
    for (let i = 1; i <= 10; i++) await createFrom(`2001:db8:1:2::${i}`).expect(201);
    expectRetryAfter(await createFrom('2001:db8:1:2:ffff::99'));
    await createFrom('2001:db8:1:3::1').expect(201);
  });

  it('does not let a bearer header bypass the guest limit', async () => {
    for (let i = 0; i < 10; i++) {
      await createFrom('203.0.113.3')
        .set('Authorization', `Bearer ${String(i).padEnd(43, 'x')}`)
        .expect(201);
    }
    const blocked = await createFrom('203.0.113.3').set(
      'Authorization',
      `Bearer ${'y'.repeat(43)}`,
    );
    expectRetryAfter(blocked);
  });

  it('allows 120 requests per minute per device, then answers 429 with Retry-After', async () => {
    const token = createWorkspaceResponseSchema.parse(
      (await createFrom('203.0.113.4').expect(201)).body,
    ).token;
    const other = createWorkspaceResponseSchema.parse(
      (await createFrom('203.0.113.4').expect(201)).body,
    ).token;
    const current = (t: string) =>
      http()
        .get('/api/workspaces/current')
        .set('X-Forwarded-For', '203.0.113.4')
        .set('Authorization', `Bearer ${t}`);

    for (let i = 0; i < 120; i++) await current(token).expect(200);
    const blocked = await current(token);
    expectRetryAfter(blocked);
    expect(Number(blocked.headers['retry-after'])).toBeLessThanOrEqual(60);
    // Лимит — на устройство, а не на IP: второе устройство за тем же адресом не задето.
    await current(other).expect(200);
  });

  it('caps requests without a token at 300 per minute per IP', async () => {
    for (let i = 0; i < 300; i++) {
      await http().get('/api/health').set('X-Forwarded-For', '203.0.113.5').expect(200);
    }
    const blocked = await http().get('/api/health').set('X-Forwarded-For', '203.0.113.5');
    expectRetryAfter(blocked);
    expect(Number(blocked.headers['retry-after'])).toBeLessThanOrEqual(60);
    await http().get('/api/health').set('X-Forwarded-For', '203.0.113.6').expect(200);
  });

  it('does not let random tokens bypass the IP cap', async () => {
    // Каждый случайный токен получает свой счётчик устройства — держит только потолок с IP.
    for (let i = 0; i < 300; i++) {
      await http()
        .get('/api/workspaces/current')
        .set('X-Forwarded-For', '203.0.113.7')
        .set('Authorization', `Bearer ${String(i).padStart(43, 'r')}`)
        .expect(401);
    }
    expectRetryAfter(
      await http()
        .get('/api/workspaces/current')
        .set('X-Forwarded-For', '203.0.113.7')
        .set('Authorization', `Bearer ${'s'.repeat(43)}`),
    );
  });

  it('counts the IP cap across all routes, not per route', async () => {
    const ip = '203.0.113.8';
    for (let i = 0; i < 150; i++)
      await http().get('/api/health').set('X-Forwarded-For', ip).expect(200);
    for (let i = 0; i < 150; i++) {
      await http().get('/api/workspaces/current').set('X-Forwarded-For', ip).expect(401);
    }
    expectRetryAfter(await http().get('/api/health').set('X-Forwarded-For', ip));
    expectRetryAfter(await http().get('/api/workspaces/current').set('X-Forwarded-For', ip));
  });

  it('applies the IP cap to authenticated requests of several devices too', async () => {
    const tokens: string[] = [];
    for (const ip of ['198.51.100.1', '198.51.100.2', '198.51.100.3']) {
      tokens.push(
        createWorkspaceResponseSchema.parse((await createFrom(ip).expect(201)).body).token,
      );
    }
    const current = (t: string) =>
      http()
        .get('/api/workspaces/current')
        .set('X-Forwarded-For', '203.0.113.9')
        .set('Authorization', `Bearer ${t}`);

    for (const token of tokens) {
      for (let i = 0; i < 100; i++) await current(token).expect(200);
    }
    expectRetryAfter(await current(tokens[0]!));
  });
});
