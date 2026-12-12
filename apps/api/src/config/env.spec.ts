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

  const PROD_DB = 'postgresql://u:p@ep-x-pooler.neon.tech/db?sslmode=verify-full';

  it('requires DATABASE_URL and WEB_ORIGIN in production', () => {
    expect(() => loadEnv({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL/);
    expect(() => loadEnv({ NODE_ENV: 'production', DATABASE_URL: PROD_DB })).toThrow(/WEB_ORIGIN/);
    expect(
      loadEnv({
        NODE_ENV: 'production',
        DATABASE_URL: PROD_DB,
        WEB_ORIGIN: 'https://q-card.pages.dev',
      }).NODE_ENV,
    ).toBe('production');
  });

  it('requires a verified TLS connection to the database in production', () => {
    for (const url of ['postgresql://u:p@h/db', 'postgresql://u:p@h/db?sslmode=require']) {
      expect(() =>
        loadEnv({
          NODE_ENV: 'production',
          DATABASE_URL: url,
          WEB_ORIGIN: 'https://q-card.pages.dev',
        }),
      ).toThrow(/sslmode=verify-full/);
    }
  });

  it.each([
    ['plain http', 'http://q-card.pages.dev'],
    ['a path', 'https://q-card.pages.dev/app'],
    ['userinfo', 'https://user@q-card.pages.dev'],
    ['a bare public suffix', 'https://pages.dev'],
  ])('rejects a production WEB_ORIGIN with %s', (_label, origin) => {
    expect(() =>
      loadEnv({ NODE_ENV: 'production', DATABASE_URL: PROD_DB, WEB_ORIGIN: origin }),
    ).toThrow(/WEB_ORIGIN/);
  });

  it('refuses to run on Render unless NODE_ENV is production', () => {
    expect(() => loadEnv({ RENDER: 'true' })).toThrow(/NODE_ENV/);
  });
});
