import { HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { HealthResponse } from '@q-card/shared';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

async function createController(health: HealthResponse): Promise<HealthController> {
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [{ provide: HealthService, useValue: { check: () => Promise.resolve(health) } }],
  }).compile();
  return moduleRef.get(HealthController);
}

describe('HealthController', () => {
  it('returns the health payload and keeps status 200 when the database is ok', async () => {
    const health: HealthResponse = { status: 'ok', version: 'dev', db: 'ok' };
    const controller = await createController(health);
    const response = { status: vi.fn() };
    await expect(controller.getHealth(response as never)).resolves.toEqual(health);
    expect(response.status).not.toHaveBeenCalled();
  });

  it('answers 503 when the database is unavailable', async () => {
    const health: HealthResponse = { status: 'degraded', version: 'dev', db: 'unavailable' };
    const controller = await createController(health);
    const response = { status: vi.fn() };
    await expect(controller.getHealth(response as never)).resolves.toEqual(health);
    expect(response.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
  });
});
