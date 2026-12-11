import type { NestExpressApplication } from '@nestjs/platform-express';
import { healthResponseSchema } from '@q-card/shared';
import request from 'supertest';
import { DATABASE } from '../src/db/database.module.js';
import { createTestApp, TEST_VERSION } from './create-test-app.js';

describe('GET /api/health (e2e)', () => {
  let app: NestExpressApplication;

  afterEach(async () => {
    await app.close();
  });

  it('responds 200 with db ok against a migrated PGlite database', async () => {
    app = await createTestApp();
    const response = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(response.body).toEqual({ status: 'ok', version: TEST_VERSION, db: 'ok' });
    expect(healthResponseSchema.safeParse(response.body).success).toBe(true);
  });

  it('responds 503 with a schema-valid body when the database is down', async () => {
    app = await createTestApp((builder) =>
      builder
        .overrideProvider(DATABASE)
        .useValue({ execute: () => Promise.reject(new Error('down')) }),
    );
    const response = await request(app.getHttpServer()).get('/api/health').expect(503);
    expect(response.body).toEqual({ status: 'degraded', version: TEST_VERSION, db: 'unavailable' });
    expect(healthResponseSchema.safeParse(response.body).success).toBe(true);
  });

  it('does not serve health without the /api prefix', async () => {
    app = await createTestApp();
    await request(app.getHttpServer()).get('/health').expect(404);
  });
});
