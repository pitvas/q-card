import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp, TEST_WEB_ORIGIN } from './create-test-app.js';

describe('HTTP setup (e2e)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('allows CORS from the web origin', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', TEST_WEB_ORIGIN)
      .expect(200);
    expect(response.headers['access-control-allow-origin']).toBe(TEST_WEB_ORIGIN);
  });

  it('exposes Retry-After to the web origin', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', TEST_WEB_ORIGIN)
      .expect(200);
    expect(response.headers['access-control-expose-headers']).toContain('Retry-After');
  });

  it('allows CORS preflight from a preview origin with the Authorization header', async () => {
    const preview = 'https://3f2a9c1b.q-card.pages.dev';
    const response = await request(app.getHttpServer())
      .options('/api/health')
      .set('Origin', preview)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');
    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(preview);
    expect(response.headers['access-control-allow-headers']).toMatch(/authorization/i);
  });

  it('does not allow CORS from a foreign origin', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', 'https://evil.example');
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('trusts exactly three proxy hops (Render load balancer and Cloudflare)', () => {
    expect(app.getHttpAdapter().getInstance().get('trust proxy')).toBe(3);
  });

  it('no longer exposes the temporary trust proxy probe', async () => {
    // Несуществующий маршрут отвечает 404 обработчиком «not found» адаптера: guard к нему не привязаны.
    await request(app.getHttpServer()).get('/api/debug/ip').expect(404);
  });
});
