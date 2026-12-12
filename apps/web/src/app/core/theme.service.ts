import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import {
  THEME_KEY,
  parseTheme,
  readPreference,
  writePreference,
  type ThemePreference,
} from './preferences';

// Равны нейтральным тонам 98 и 6 темы (--mat-sys-surface), как в <meta> в index.html.
const THEME_COLOR_LIGHT = '#fbf8ff';
const THEME_COLOR_DARK = '#121319';

/**
 * Тема: «как в системе», светлая или тёмная. Тема Material построена на light-dark(),
 * поэтому достаточно класса на <html>, который задаёт color-scheme (styles.scss).
 * До загрузки Angular тот же класс ставит встроенный скрипт в index.html.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly doc = inject(DOCUMENT);
  private readonly root = this.doc.documentElement;
  /** Цвета из index.html для режима «как в системе»: там их выбирает media-запрос. */
  private readonly metas = Array.from(
    this.doc.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
  ).map((meta) => ({ meta, original: meta.content }));
  private readonly current = signal<ThemePreference>(parseTheme(readPreference(THEME_KEY)));
  /** Только для чтения: менять тему — через set(), чтобы выбор сохранился и применился. */
  readonly preference = this.current.asReadonly();

  constructor() {
    this.apply(this.preference());
  }

  set(preference: ThemePreference): void {
    this.current.set(preference);
    writePreference(THEME_KEY, preference);
    this.apply(preference);
  }

  private apply(preference: ThemePreference): void {
    this.root.classList.toggle('theme-light', preference === 'light');
    this.root.classList.toggle('theme-dark', preference === 'dark');
    // Принудительная тема красит адресную строку в свой цвет, а не в цвет системной схемы.
    for (const { meta, original } of this.metas) {
      meta.content =
        preference === 'light'
          ? THEME_COLOR_LIGHT
          : preference === 'dark'
            ? THEME_COLOR_DARK
            : original;
    }
  }
}
