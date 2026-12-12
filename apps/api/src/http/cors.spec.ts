import { isAllowedOrigin } from './cors.js';

const WEB = 'https://q-card.pages.dev';

describe('isAllowedOrigin', () => {
  it.each([
    ['the production origin', 'https://q-card.pages.dev'],
    ['a deployment preview', 'https://3f2a9c1b.q-card.pages.dev'],
    ['a branch alias preview', 'https://m2-prod-skeleton.q-card.pages.dev'],
  ])('allows %s', (_label, origin) => {
    expect(isAllowedOrigin(origin, WEB)).toBe(true);
  });

  it.each([
    ['another site', 'https://evil.example'],
    ['a look-alike suffix', 'https://q-card.pages.dev.evil.example'],
    ['a look-alike prefix', 'https://evil-q-card.pages.dev'],
    ['a nested subdomain', 'https://a.b.q-card.pages.dev'],
    ['plain http', 'http://q-card.pages.dev'],
    ['another port', 'https://q-card.pages.dev:8443'],
    ['the opaque null origin', 'null'],
  ])('rejects %s', (_label, origin) => {
    expect(isAllowedOrigin(origin, WEB)).toBe(false);
  });
});
