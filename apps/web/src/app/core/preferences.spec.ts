import {
  LANG_KEY,
  THEME_KEY,
  parseTheme,
  readPreference,
  resolveLang,
  writePreference,
} from './preferences';

describe('preferences', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('uses keys that the inline theme script in index.html relies on', () => {
    expect(THEME_KEY).toBe('q-card.theme');
    expect(LANG_KEY).toBe('q-card.lang');
  });

  it('round-trips a value through localStorage', () => {
    writePreference(THEME_KEY, 'dark');
    expect(readPreference(THEME_KEY)).toBe('dark');
  });

  it('survives a storage that throws (private mode, disabled storage)', () => {
    localStorage.setItem(THEME_KEY, 'dark');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(() => writePreference(THEME_KEY, 'dark')).not.toThrow();
    expect(readPreference(THEME_KEY)).toBeNull();
  });

  it.each([
    ['light', 'light'],
    ['dark', 'dark'],
    ['system', 'system'],
    [null, 'system'],
    ['purple', 'system'],
  ])('parses theme %s as %s', (stored, expected) => {
    expect(parseTheme(stored)).toBe(expected);
  });

  it.each([
    ['ru', 'en-US', 'ru'],
    ['en', 'ru-RU', 'en'],
    [null, 'ru-RU', 'ru'],
    [null, 'RU', 'ru'],
    [null, 'uk-UA', 'en'],
    [null, undefined, 'en'],
    ['de', 'de-DE', 'en'],
  ])('resolves saved %s with browser %s to %s', (saved, browser, expected) => {
    expect(resolveLang(saved, browser)).toBe(expected);
  });
});
