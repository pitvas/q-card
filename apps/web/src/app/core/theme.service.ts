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
  readonly preference = signal<ThemePreference>(parseTheme(readPreference(THEME_KEY)));

  constructor() {
    this.apply(this.preference());
  }

  set(preference: ThemePreference): void {
    this.preference.set(preference);
    writePreference(THEME_KEY, preference);
    this.apply(preference);
  }

  private apply(preference: ThemePreference): void {
    this.root.classList.toggle('theme-light', preference === 'light');
    this.root.classList.toggle('theme-dark', preference === 'dark');
  }
}
