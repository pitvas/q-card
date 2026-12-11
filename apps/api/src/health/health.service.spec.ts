import { Test } from '@nestjs/testing';
import { healthResponseSchema } from '@q-card/shared';
import { ENV } from '../config/env.js';
import { DATABASE } from '../db/database.module.js';
import { HealthService } from './health.service.js';

async function createService(execute: () => Promise<unknown>): Promise<HealthService> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      HealthService,
      { provide: DATABASE, useValue: { execute } },
      { provide: ENV, useValue: { APP_VERSION: 'abc1234' } },
    ],
  }).compile();
  return moduleRef.get(HealthService);
}

describe('HealthService', () => {
  it('reports ok when the database answers', async () => {
    const service = await createService(() => Promise.resolve({ rows: [] }));
    await expect(service.check()).resolves.toEqual({
      status: 'ok',
      version: 'abc1234',
      db: 'ok',
    });
  });

  it('reports degraded when the database query fails', async () => {
    const service = await createService(() => Promise.reject(new Error('connection refused')));
    const result = await service.check();
    expect(result).toEqual({ status: 'degraded', version: 'abc1234', db: 'unavailable' });
    expect(healthResponseSchema.safeParse(result).success).toBe(true);
  });
});
