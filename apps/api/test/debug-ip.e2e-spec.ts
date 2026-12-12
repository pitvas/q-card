import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp } from './create-test-app.js';

describe('GET /api/debug/ip (e2e, temporary)', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('echoes the client IP chosen by trust proxy and the raw forwarding headers', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/debug/ip')
      // Как на Render: подделка клиента, сам клиент, узел Cloudflare, балансировщик Render.
      .set('X-Forwarded-For', '198.51.100.7, 203.0.113.9, 104.23.122.64, 10.29.95.47')
      .set('CF-Connecting-IP', '203.0.113.9')
      .expect(200);
    expect(response.body).toEqual({
      ip: '203.0.113.9',
      forwardedFor: '198.51.100.7, 203.0.113.9, 104.23.122.64, 10.29.95.47',
      cfConnectingIp: '203.0.113.9',
    });
  });
});
