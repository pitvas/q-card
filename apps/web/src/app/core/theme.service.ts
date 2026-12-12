import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import {
  THEME_KEY,
  parseTheme,
  readPreference,
  writePreference,
  type ThemePreference,
} from './preferences';

/**
 * Тема: «как в системе», светлая или тёмная. Тема Material построена на light-dark(),
 * поэтому достаточно класса на <html>, который задаёт color-scheme (styles.scss).
 * До загрузки Angular тот же класс ставит встроенный скрипт в index.html.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly root = inject(DOCUMENT).documentElement;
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
  }
}
