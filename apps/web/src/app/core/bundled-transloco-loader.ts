import { Injectable } from '@angular/core';
import type { Translation, TranslocoLoader } from '@jsverse/transloco';
import type { Lang } from './preferences';

/**
 * Переводы входят в сборку ленивыми чанками с того же origin, без запросов к API (DECISIONS §9).
 * Офлайн они работают, когда service worker (M6) кэширует чанки заранее.
 */
const TRANSLATIONS: Record<Lang, () => Promise<{ default: Translation }>> = {
  en: () => import('../../i18n/en.json'),
  ru: () => import('../../i18n/ru.json'),
};

@Injectable({ providedIn: 'root' })
export class BundledTranslocoLoader implements TranslocoLoader {
  getTranslation(lang: string): Promise<Translation> {
    const load = TRANSLATIONS[lang as Lang] ?? TRANSLATIONS.en;
    return load().then((module) => module.default);
  }
}
