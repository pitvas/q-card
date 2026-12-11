import { Test } from '@nestjs/testing';
import { healthResponseSchema } from '@q-card/shared';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  let controller: HealthController;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();
    controller = moduleRef.get(HealthController);
  });

  it('returns a payload that matches the shared schema', () => {
    const result = healthResponseSchema.safeParse(controller.getHealth());
    expect(result.success).toBe(true);
  });

  it('reports the version from APP_VERSION', () => {
    process.env.APP_VERSION = '1.2.3';
    try {
      expect(controller.getHealth().version).toBe('1.2.3');
    } finally {
      delete process.env.APP_VERSION;
    }
  });

  it('falls back to "dev" when APP_VERSION is not set', () => {
    delete process.env.APP_VERSION;
    expect(controller.getHealth().version).toBe('dev');
  });
});
