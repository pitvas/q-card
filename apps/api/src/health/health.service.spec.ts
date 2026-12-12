import { Logger } from '@nestjs/common';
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

  it('logs why the database check failed', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const service = await createService(() => Promise.reject(new Error('connection refused')));
    await service.check();
    expect(warn).toHaveBeenCalledWith('Database check failed: connection refused');
    warn.mockRestore();
  });

  describe('caching a healthy database check', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-12T10:00:00Z'));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('does not query the database again within 30 minutes of a successful check', async () => {
      const execute = vi.fn(() => Promise.resolve({ rows: [] }));
      const service = await createService(execute);
      await service.check();
      vi.setSystemTime(new Date('2026-12-12T10:29:59Z'));
      await expect(service.check()).resolves.toMatchObject({ db: 'ok' });
      expect(execute).toHaveBeenCalledTimes(1);
    });

    it('queries the database again once 30 minutes have passed', async () => {
      const execute = vi.fn(() => Promise.resolve({ rows: [] }));
      const service = await createService(execute);
      await service.check();
      vi.setSystemTime(new Date('2026-12-12T10:30:00Z'));
      await service.check();
      expect(execute).toHaveBeenCalledTimes(2);
    });

    it('does not cache a failed check', async () => {
      const execute = vi
        .fn<() => Promise<unknown>>()
        .mockRejectedValueOnce(new Error('down'))
        .mockResolvedValueOnce({ rows: [] });
      const service = await createService(execute);
      await expect(service.check()).resolves.toMatchObject({ db: 'unavailable' });
      await expect(service.check()).resolves.toMatchObject({ db: 'ok' });
      expect(execute).toHaveBeenCalledTimes(2);
    });
  });
});
