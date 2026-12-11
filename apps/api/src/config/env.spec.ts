import { loadEnv } from './env.js';

describe('loadEnv', () => {
  it('applies local defaults when nothing is set', () => {
    expect(loadEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      APP_VERSION: 'dev',
      PGLITE_DATA_DIR: '.data/pglite',
    });
  });

  it('treats empty strings as unset', () => {
    expect(loadEnv({ APP_VERSION: '', DATABASE_URL: '' }).APP_VERSION).toBe('dev');
    expect(loadEnv({ DATABASE_URL: '' }).DATABASE_URL).toBeUndefined();
  });

  it('coerces PORT to a number', () => {
    expect(loadEnv({ PORT: '10000' }).PORT).toBe(10000);
  });

  it('accepts a Postgres connection string and a web origin', () => {
    const env = loadEnv({
      DATABASE_URL:
        'postgresql://user:pass@ep-x-pooler.eu-central-1.aws.neon.tech/db?sslmode=require',
      WEB_ORIGIN: 'https://q-card.pages.dev',
    });
    expect(env.DATABASE_URL).toContain('neon.tech');
    expect(env.WEB_ORIGIN).toBe('https://q-card.pages.dev');
  });

  it('rejects a malformed WEB_ORIGIN', () => {
    expect(() => loadEnv({ WEB_ORIGIN: 'q-card.pages.dev' })).toThrow();
  });

  it('requires DATABASE_URL and WEB_ORIGIN in production', () => {
    expect(() => loadEnv({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL/);
    expect(() =>
      loadEnv({ NODE_ENV: 'production', DATABASE_URL: 'postgresql://u:p@h/db' }),
    ).toThrow(/WEB_ORIGIN/);
    expect(
      loadEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://u:p@h/db',
        WEB_ORIGIN: 'https://q-card.pages.dev',
      }).NODE_ENV,
    ).toBe('production');
  });
});
