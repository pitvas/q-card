import { describe, expect, it } from 'vitest';
import {
  authErrorSchema,
  createWorkspaceResponseSchema,
  currentWorkspaceResponseSchema,
  DEVICE_TOKEN_PATTERN,
} from './workspace.js';

const TOKEN = 'a'.repeat(43);

describe('workspace contracts', () => {
  it('accepts a 256-bit base64url device token only', () => {
    expect(DEVICE_TOKEN_PATTERN.test(TOKEN)).toBe(true);
    expect(DEVICE_TOKEN_PATTERN.test('A-_0'.repeat(10) + 'abc')).toBe(true);
    expect(DEVICE_TOKEN_PATTERN.test('a'.repeat(42))).toBe(false);
    expect(DEVICE_TOKEN_PATTERN.test('a'.repeat(44))).toBe(false);
    expect(DEVICE_TOKEN_PATTERN.test('a'.repeat(42) + '=')).toBe(false);
    expect(DEVICE_TOKEN_PATTERN.test('a'.repeat(42) + '+')).toBe(false);
  });

  it('parses the create-workspace response', () => {
    expect(createWorkspaceResponseSchema.parse({ token: TOKEN })).toEqual({ token: TOKEN });
    expect(() => createWorkspaceResponseSchema.parse({ token: 'short' })).toThrow();
  });

  it('parses the current-workspace response', () => {
    const body = {
      id: '0b9c1f2e-3d4a-4b5c-8d6e-7f8091a2b3c4',
      createdAt: '2026-12-12T10:00:00.000Z',
    };
    expect(currentWorkspaceResponseSchema.parse(body)).toEqual(body);
    expect(() => currentWorkspaceResponseSchema.parse({ ...body, id: 'nope' })).toThrow();
    expect(() =>
      currentWorkspaceResponseSchema.parse({ ...body, createdAt: 'yesterday' }),
    ).toThrow();
  });

  it('knows the 401 error codes', () => {
    expect(authErrorSchema.parse({ code: 'missing_token', message: 'x' }).code).toBe(
      'missing_token',
    );
    expect(authErrorSchema.parse({ code: 'workspace_not_found', message: 'x' }).code).toBe(
      'workspace_not_found',
    );
    expect(() => authErrorSchema.parse({ code: 'other', message: 'x' })).toThrow();
  });
});
