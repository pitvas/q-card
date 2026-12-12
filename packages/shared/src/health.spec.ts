import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from './health.js';

describe('healthResponseSchema', () => {
  it('accepts a healthy response', () => {
    expect(
      healthResponseSchema.safeParse({ status: 'ok', version: 'abc1234', db: 'ok' }).success,
    ).toBe(true);
  });

  it('accepts a degraded response with the database unavailable', () => {
    expect(
      healthResponseSchema.safeParse({ status: 'degraded', version: 'dev', db: 'unavailable' })
        .success,
    ).toBe(true);
  });

  it('rejects a response without the db field', () => {
    expect(healthResponseSchema.safeParse({ status: 'ok', version: 'dev' }).success).toBe(false);
  });

  it('rejects an empty version', () => {
    expect(healthResponseSchema.safeParse({ status: 'ok', version: '', db: 'ok' }).success).toBe(
      false,
    );
  });
});
