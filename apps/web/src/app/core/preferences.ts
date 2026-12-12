/** Выбор темы и языка хранится только на устройстве (DECISIONS §9). */
export const THEME_KEY = 'q-card.theme';
export const LANG_KEY = 'q-card.lang';

export type ThemePreference = 'system' | 'light' | 'dark';
export type Lang = 'en' | 'ru';
export const LANGS: readonly Lang[] = ['en', 'ru'];

/** localStorage может быть недоступен (приватный режим, запрет сайта) — тогда выбор просто не сохраняется. */
export function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePreference(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Выбор действует до перезагрузки.
  }
}

export function parseTheme(stored: string | null): ThemePreference {
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

/** Сохранённый язык, иначе RU для браузера на русском, иначе EN (DECISIONS §6, §9). */
export function resolveLang(saved: string | null, browserLang: string | undefined): Lang {
  if (saved === 'en' || saved === 'ru') return saved;
  return browserLang?.toLowerCase().startsWith('ru') ? 'ru' : 'en';
}
