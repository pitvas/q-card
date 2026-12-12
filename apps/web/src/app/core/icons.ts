import { inject, provideAppInitializer, type EnvironmentProviders } from '@angular/core';
import { MatIconRegistry } from '@angular/material/icon';
import { DomSanitizer } from '@angular/platform-browser';
import brightnessAuto from '@material-symbols/svg-400/outlined/brightness_auto.svg';
import darkMode from '@material-symbols/svg-400/outlined/dark_mode.svg';
import lightMode from '@material-symbols/svg-400/outlined/light_mode.svg';
import settings from '@material-symbols/svg-400/outlined/settings.svg';

/**
 * Иконки Material Symbols — отдельные SVG в сборке, без шрифта иконок (~4 МБ) и Google Fonts (DECISIONS §9).
 * Новая иконка: импорт файла из @material-symbols/svg-400/outlined и строка здесь.
 */
export const ICONS: Readonly<Record<string, string>> = {
  brightness_auto: brightnessAuto,
  dark_mode: darkMode,
  light_mode: lightMode,
  settings,
};

export function provideIcons(): EnvironmentProviders {
  return provideAppInitializer(() => {
    const registry = inject(MatIconRegistry);
    const sanitizer = inject(DomSanitizer);
    for (const [name, svg] of Object.entries(ICONS)) {
      // Доверие оправдано: строки — файлы из npm-пакета, вшитые в сборку, а не данные пользователя.
      registry.addSvgIconLiteral(name, sanitizer.bypassSecurityTrustHtml(svg));
    }
  });
}
