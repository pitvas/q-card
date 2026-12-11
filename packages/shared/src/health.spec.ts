import { describe, expect, it } from 'vitest';
import { healthResponseSchema } from './health.js';

describe('healthResponseSchema', () => {
  it('accepts a valid health payload', () => {
    const payload = { status: 'ok', version: '0.0.0' };
    expect(healthResponseSchema.parse(payload)).toEqual(payload);
  });

  it('rejects an unknown status', () => {
    const result = healthResponseSchema.safeParse({ status: 'down', version: '0.0.0' });
    expect(result.success).toBe(false);
  });

  it('rejects an empty version', () => {
    const result = healthResponseSchema.safeParse({ status: 'ok', version: '' });
    expect(result.success).toBe(false);
  });
});
