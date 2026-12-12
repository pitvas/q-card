import { DEVICE_TOKEN_PATTERN } from '@q-card/shared';
import { generateDeviceToken, hashDeviceToken, parseBearer } from './device-token.js';

describe('device token', () => {
  it('generates 256-bit base64url tokens that never repeat', () => {
    const tokens = new Set(Array.from({ length: 100 }, () => generateDeviceToken()));
    expect(tokens.size).toBe(100);
    for (const token of tokens) expect(token).toMatch(DEVICE_TOKEN_PATTERN);
  });

  it('hashes with SHA-256 into 64 hex chars, deterministically', () => {
    const token = generateDeviceToken();
    expect(hashDeviceToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashDeviceToken(token)).toBe(hashDeviceToken(token));
    expect(hashDeviceToken(token)).not.toBe(hashDeviceToken(generateDeviceToken()));
    // Известный вектор: sha256("abc").
    expect(hashDeviceToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('extracts a well-formed bearer token and rejects everything else', () => {
    const token = 'a'.repeat(43);
    expect(parseBearer(`Bearer ${token}`)).toBe(token);
    expect(parseBearer(`bearer ${token}`)).toBe(token);
    expect(parseBearer(undefined)).toBeNull();
    expect(parseBearer('')).toBeNull();
    expect(parseBearer(token)).toBeNull();
    expect(parseBearer(`Basic ${token}`)).toBeNull();
    expect(parseBearer(`Bearer ${token} extra`)).toBeNull();
    expect(parseBearer(`Bearer  ${token}`)).toBeNull();
    expect(parseBearer('Bearer short')).toBeNull();
  });
});
